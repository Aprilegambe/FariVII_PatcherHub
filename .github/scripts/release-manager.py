"""Publish explicitly scheduled draft releases; never mutate an unsolicited draft."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import zlib
from zoneinfo import ZoneInfo

STATE = Path(".github/release-state.json")
DIRS = {"eng": "INGLESE", "ita": "ITALIANO", "def": "DEFINITIVE"}
LABELS = {"eng": "Patch inglese", "ita": "Traduzione italiana", "def": "DEFINITIVE"}
MARKER = re.compile(r"\n?<!-- FARIVII-SCHEDULE (\{[^\n]*\}) -->")
NAMES = {"boundless-black-2": "Boundless Black 2", "heartfelt-gold": "Heartfelt Gold",
         "platinum-reforged": "Platinum Reforged"}
ROME = ZoneInfo("Europe/Rome")
UTC = dt.timezone.utc

def require(test, message):
    if not test:
        raise ValueError(message)

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def api(endpoint, method="GET", body=None, paginate=False):
    cmd = ["gh", "api", endpoint, "--method", method]
    if paginate:
        cmd += ["--paginate", "--slurp"]
    if body is not None:
        cmd += ["--input", "-"]
    result = subprocess.run(cmd, input=json.dumps(body) if body is not None else None,
                            stdout=subprocess.PIPE, text=True, check=True)
    return json.loads(result.stdout) if result.stdout else None

def endpoint(path=""):
    return "repos/" + os.environ["GITHUB_REPOSITORY"] + path

def releases():
    return [r for page in api(endpoint("/releases?per_page=100"), paginate=True) for r in page]

def release(id_):
    return api(endpoint(f"/releases/{id_}"))

def set_release(r, **fields):
    return api(endpoint(f"/releases/{r['id']}"), "PATCH", fields)

def notes(r):
    return r.get("body") or ""

def schedule(r):
    m = MARKER.search(notes(r))
    return json.loads(m.group(1)) if m else None

def set_schedule(r, plan):
    body = MARKER.sub("", notes(r)).rstrip()
    if plan:
        body += "\n\n<!-- FARIVII-SCHEDULE " + json.dumps(plan, separators=(",", ":")) + " -->"
    set_release(r, body=body)

def now():
    return dt.datetime.now(UTC)

def date_italian(value):
    local = dt.datetime.strptime(value, "%Y-%m-%d %H:%M")
    require(local.strftime("%Y-%m-%d %H:%M") == value, "Usa AAAA-MM-GG HH:MM (ora italiana).")
    candidates = {local.replace(tzinfo=ROME, fold=i).astimezone(UTC) for i in (0, 1)
                  if local.replace(tzinfo=ROME, fold=i).astimezone(UTC).astimezone(ROME).replace(tzinfo=None) == local}
    require(len(candidates) == 1, "Orario ambiguo o inesistente per cambio ora legale.")
    return candidates.pop()

def version_base(version):
    require(re.fullmatch(r"\d{1,3}\.\d{1,3}(?:\.\d{1,3})?(?: v\d{1,5})?", version),
            "Versione non valida: es. 1.1.0 v16 oppure 1.0.16.")
    return version.split()[0]

def asset_info(asset):
    name = asset["name"]
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,180}\.(?:bps|xdelta)", name, re.I),
            f"Nome non supportato: {name}. Usa lettere, numeri, punti, trattini e underscore.")
    require(asset["state"] == "uploaded" and 8 < asset["size"] < 100 * 1024**2,
            f"File non pronto o sopra il limite GitHub: {name}.")
    return {"id": asset["id"], "name": name, "size": asset["size"], "digest": asset.get("digest")}

def build_plan(r, inputs, current):
    game = inputs["game"]
    version = inputs["version"].strip()
    version_base(version)
    require(game in NAMES, "Seleziona un gioco.")
    require(r["draft"] and (r.get("tag_name") or inputs["operation"] == "test"),
            "Crea una release in bozza con un nuovo tag.")
    if r.get("tag_name"):
        require(not git("ls-remote", "--tags", "origin", f"refs/tags/{r['tag_name']}"),
                "Il tag esiste già: usa un nuovo tag.")
    selected = {}
    for key, field in (("eng", "english_asset"), ("ita", "italian_asset"), ("def", "definitive_asset")):
        name = inputs.get(field, "").strip()
        if not name:
            continue
        require(key in current[game]["patches"], "DEFINITIVE esiste soltanto per Boundless.")
        matches = [a for a in r["assets"] if a["name"] == name]
        require(len(matches) == 1, f"Allegato non trovato nella bozza: {name}")
        selected[key] = asset_info(matches[0])
    require(selected, "Indica almeno un nome di file tra gli allegati.")
    require(len({a["id"] for a in selected.values()}) == len(selected), "Ogni patch deve essere un file distinto.")
    mode = inputs["operation"]
    when = date_italian(inputs["publish_at"].strip()) if mode == "programma" else now()
    require(mode != "programma" or when > now(), "La data deve essere futura.")
    return {"game": game, "version": version, "when": when.isoformat(),
            "assets": selected, "tag": r["tag_name"], "release_id": r["id"]}

def download_asset(r, expected, target):
    actual = [a for a in r["assets"] if a["id"] == expected["id"]]
    require(len(actual) == 1 and asset_info(actual[0]) == expected,
            f"Allegato cambiato dopo la programmazione: {expected['name']}. Riprogramma.")
    with target.open("wb") as file:
        subprocess.run(["gh", "api", endpoint(f"/releases/assets/{expected['id']}"),
                        "-H", "Accept: application/octet-stream"], stdout=file, check=True)
    data = target.read_bytes()
    require(len(data) == expected["size"], f"Download incompleto: {expected['name']}")
    digest = hashlib.sha256(data).hexdigest()
    require(not expected["digest"] or expected["digest"] == "sha256:" + digest,
            f"SHA256 non corrispondente: {expected['name']}")
    validate_bytes(expected["name"], data)
    return digest

def validate_bytes(name, data):
    if name.lower().endswith(".bps"):
        require(len(data) >= 19 and data[:4] == b"BPS1", f"BPS non valido: {name}")
        require(zlib.crc32(data[:-4]) == struct.unpack("<I", data[-4:])[0],
                f"Checksum BPS non valido: {name}")
    else:
        require(len(data) >= 8 and data[:3] == b"\xd6\xc3\xc4", f"XDelta non valido: {name}")

def edit(path, transform):
    path = Path(path)
    original = path.read_text()
    changed = transform(original)
    if changed != original:
        path.write_text(changed)

def sub_once(pattern, replacement, text):
    changed, n = re.subn(pattern, replacement, text, count=1, flags=re.S)
    require(n == 1, "Riferimento atteso assente: " + pattern)
    return changed

def update_versions(text, old, new):
    # Replace the displayed version, not filenames; callers limit to display-only HTML.
    pattern = r"(?<![\d.])(?:" + "|".join(re.escape(v) for v in
        sorted({old["version"], old["base"]}, key=len, reverse=True)) + r")(?![\d.])"
    return re.sub(pattern, lambda _: new["version"], text)

def render(game, old, new):
    patches = new["patches"]
    title = NAMES[game]
    edit(f"{game}/index.html", lambda s: update_versions(s, old, new))
    edit("index.html", lambda s: sub_once(
        r'(<a class="game[^"]*" href="' + re.escape(game) + r'/index\.html">\s*<span class="version">)[^<]*(</span>)',
        lambda m: m[1] + "v" + new["version"] + m[2], s))
    def update_patcher_html(s):
        s = sub_once(r'<div class="eyebrow">[^<]*</div>',
                     lambda m: update_versions(m[0], old, new), s)
        if game == "boundless-black-2":
            for key, p in patches.items():
                label = {"eng": "Boundless ENG", "ita": "Boundless ITA", "def": "Boundless DEFINITIVE"}[key]
                line = f" {key}:{{path:'{game}/{p['path']}',name:'{label}',ext:'{p['format']}',size:{p['size']}}}"
                s = sub_once(r"(?m)^ " + key + r":\{[^\n]*?\}", lambda _: line, s)
            if "buffer.byteLength!==info.size" not in s:
                s = s.replace("   const signature=new Uint8Array(buffer", "   if(buffer.byteLength!==info.size)throw new Error('Download incompleto: '+info.name);\n   const signature=new Uint8Array(buffer", 1)
            names = [f"Boundless Black 2 {code} {patches[k]['version']}" for k, code in
                     (("eng","ENG"),("ita","ITA"),("def","DEFINITIVE"))]
            s = sub_once(r"const chosenName=chosen==='eng'\?[^;]+;",
                         lambda _: f"const chosenName=chosen==='eng'?'{names[0]}':chosen==='ita'?'{names[1]}':'{names[2]}';", s)
        else:
            s = sub_once(r'src="patcher\.js(?:\?[^"]*)?"',
                         lambda _: f'src="patcher.js?v={new["revision"]}"', s)
        return s

    edit(f"{game}/applica-patch.html", update_patcher_html)
    if game != "boundless-black-2":
        def patcher(s):
            for key, code in (("eng", "ENG"), ("ita", "ITA")):
                p = patches[key]
                # Rebuild the stage including exact byte count and format.
                source = "ROM originale compatibile" if key == "eng" else f"{title} {patches['eng']['version']} gia patchato"
                line = f"{{name:'{title} {code}',path:'{p['path']}',format:'{p['format']}',size:{p['size']},sourceName:'{source}'}}"
                s = sub_once(r"\{name:'" + re.escape(title + " " + code) + r"',path:[^\n]*?\}",
                             lambda _: line, s)
            s = sub_once(r"downloadLink\.download=[^;]+;",
                         lambda _: "downloadLink.download=" + json.dumps(title.replace(" ", "-") + "-") +
                         "+(chosenLanguage()==='eng'?" + json.dumps(patches["eng"]["version"].replace(" ", "-")+"-ENG") +
                         ":" + json.dumps(patches["ita"]["version"].replace(" ", "-")+"-ITA") + ")+'.nds';", s)
            return s.replace("Aprilegambe/FariVII_PatcherHub", "Mancussso/FariVII_PatcherHub")
        edit(f"{game}/patcher.js", patcher)
    def ios(s):
        # Replace each download card and its matching filename in instructions.
        for key, p in patches.items():
            previous = old["patches"][key]
            format_name = {"bps": "BPS", "xdelta": "XDelta"}[p["format"]]
            optional = " · facoltativa" if key == "def" else ""
            card = f'<a class="download" href="{p["path"]}" download="{p["download"]}"><strong>{LABELS[key]} · v{p["version"]}</strong><small>File: <code>{p["download"]}</code><br>Formato {format_name}{optional}</small><span>Scarica patch ↓</span></a>'
            s = sub_once(r'<a class="download"[^>]*><strong>' + re.escape(LABELS[key]) + r'[^<]*</strong>.*?</a>', lambda _: card, s)
            s = s.replace(f"<code>{previous['download']}</code>", f"<code>{p['download']}</code>")
        # Keep the requirements truthful for partial updates.
        if game == "boundless-black-2":
            s = sub_once(r"Le patch di Boundless Black 2 versione [^<]+",
                         lambda _: f"Le patch di Boundless Black 2, scaricabili qui sotto.", s) if "Le patch di Boundless Black 2 versione " in s else s
            s = s.replace(" Phosphor deve supportare il formato BPS.", "")
        else:
            for key, prefix in (("eng","La patch inglese versione "), ("ita","La patch della traduzione italiana versione ")):
                s = sub_once(re.escape(prefix)+r"[^<]*\.</li>", lambda _: prefix+patches[key]["version"]+".</li>", s)
            s = s.replace(" La patch italiana è in formato BPS: prima di procedere, verifica che Phosphor Emulator supporti questo formato.", "")
        return s
    edit(f"{game}/applica-patch-ios.html", ios)
    edit("patch-update.js", lambda s: sub_once("'" + re.escape(game) + r"':'[^']*'",
              lambda _: "'" + game + "':'" + new["version"] + "'", s))
    crc = Path(game) / "crc.json"
    d = json.loads(crc.read_text())
    if "current_version" in d:
        d["current_version"] = new["version"]
        crc.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n")

def apply_plan(r, plan, state, tmp):
    game = plan["game"]
    require(game in NAMES and r["draft"] and r["id"] == plan["release_id"] and
            r["tag_name"] == plan["tag"], "Bozza/tag cambiato; riprogramma.")
    old = state[game]
    for key, patch in old["patches"].items():
        require((Path(game) / patch["path"]).is_file(), "Patch esistente assente: " + patch["path"])
        if key not in plan["assets"]:
            require((Path(game) / patch["path"]).stat().st_size == patch["size"],
                    "Patch non selezionata cambiata fuori dal manager: " + patch["path"])
    new = json.loads(json.dumps(old))
    version_base(plan["version"])
    new["version"] = plan["version"]
    new["base"] = version_base(plan["version"])
    new["revision"] = str(r["id"])
    new["last_release_id"] = r["id"]
    for key, expected in plan["assets"].items():
        require(key in old["patches"], "Tipo di patch non ammesso.")
        target = tmp / key
        digest = download_asset(r, expected, target)
        name = expected["name"]
        ext = name.rsplit(".", 1)[-1].lower()
        # Immutable-by-content path avoids stale caches even when an upload reuses its name.
        path = f"PATCH/{DIRS[key]}/{digest[:12]}-{name}"
        oldfile = Path(game) / old["patches"][key]["path"]
        destination = Path(game) / path
        require(oldfile.is_file(), f"Patch precedente non trovata: {oldfile}. Controlla lo stato.")
        require(oldfile.parent == destination.parent, "Destinazione inattesa.")
        shutil.copyfile(target, destination)
        if oldfile != destination:
            oldfile.unlink()
        new["patches"][key] = {"path": path, "download": name, "format": ext,
                                  "size": expected["size"], "version": plan["version"] if key != "eng" else new["base"]}
    render(game, old, new)
    state[game] = new
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n")
    git("diff", "--check")

def check_pages():
    config = api(endpoint("/pages"))
    require(config.get("build_type", "legacy") == "legacy" and config.get("source", {}).get("branch") == "main"
            and config.get("source", {}).get("path") == "/",
            "GitHub Pages deve essere configurato su Deploy from a branch: main / (root).")

def pages_build():
    # A GITHUB_TOKEN push alone does not trigger a branch-based Pages build.
    check_pages()
    revision = git("rev-parse", "HEAD")
    latest = api(endpoint("/pages/builds/latest"))
    if latest.get("commit") == revision and latest.get("status") == "built":
        return revision
    api(endpoint("/pages/builds"), "POST")
    for _ in range(60):
        b = api(endpoint("/pages/builds/latest"))
        if b.get("commit") == revision:
            require(b["status"] != "errored", "Build Pages fallita: " + str(b.get("error")))
            if b["status"] == "built":
                return revision
        time.sleep(10)
    raise RuntimeError("Attesa deploy Pages scaduta. Riprova il workflow; la bozza rimane programmata.")

def publish(r, plan, state, tmp, prepared=False):
    check_pages()
    game = plan["game"]
    # Retry safely if the commit succeeded but the build/publish step failed.
    if prepared or state[game].get("last_release_id") != r["id"]:
        require(not git("ls-remote", "--tags", "origin", f"refs/tags/{plan['tag']}"), "Tag occupato.")
        if not prepared:
            apply_plan(r, plan, state, tmp)
        fresh = release(r["id"])
        require(fresh["draft"] and schedule(fresh) == plan and fresh["tag_name"] == plan["tag"],
                "Programmazione cambiata: aggiornamento annullato.")
        for expected in plan["assets"].values():
            require(any(a["id"] == expected["id"] and asset_info(a) == expected for a in fresh["assets"]),
                    "Allegato cambiato dopo la verifica: riprogramma.")
        git("config", "user.name", "github-actions[bot]")
        git("config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com")
        git("add", "--", game, "index.html", "patch-update.js", str(STATE))
        git("commit", "-m", f"Release {game} {plan['version']} ({plan['tag']})")
        git("push", "origin", "HEAD:main")
    else:
        for expected in plan["assets"].values():
            require(any(a["id"] == expected["id"] and asset_info(a) == expected for a in r["assets"]),
                    "File della bozza cambiato: non pubblicato.")
    revision = pages_build()
    fresh = release(r["id"])
    require(fresh["draft"] and schedule(fresh) == plan and fresh["tag_name"] == plan["tag"],
            "Programmazione cambiata durante il deploy: release non pubblicata.")
    set_release(fresh, body=MARKER.sub("", notes(fresh)).rstrip(), draft=False, target_commitish=revision)
    print("Release pubblicata:", plan["tag"])

def main():
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    current = json.loads(STATE.read_text())
    all_releases = releases()
    inputs = event.get("inputs") or {}
    with tempfile.TemporaryDirectory() as directory:
        tmp = Path(directory)
        if not inputs:
            due = []
            for r in all_releases:
                if r["draft"] and (p := schedule(r)):
                    if dt.datetime.fromisoformat(p["when"]) <= now():
                        due.append((r, p))
            if not due:
                print("Nessuna release programmata in scadenza.")
                return
            # One at a time; retries cannot be overtaken by a later release.
            r, plan = min(due, key=lambda x: x[1]["when"])
            publish(r, plan, current, tmp)
            return
        mode = inputs["operation"]
        tag = inputs.get("release_tag", "").strip()
        if mode == "test" and re.fullmatch(r"id:\d+", tag):
            matches = [r for r in all_releases if r["draft"] and str(r["id"]) == tag[3:]]
        else:
            matches = [r for r in all_releases if r["draft"] and r.get("tag_name") == tag and tag]
        require(len(matches) == 1, "Bozza con questo tag non trovata. Salva la release come Draft.")
        r = matches[0]
        if mode == "annulla":
            require(current.get((schedule(r) or {}).get("game"), {}).get("last_release_id") != r["id"],
                    "Aggiornamento gia trasferito su main: completa il deploy prima di annullare.")
            set_schedule(r, None)
            print("Programmazione annullata; la bozza resta privata.")
            return
        require(mode in ("test", "programma", "pubblica-ora"), "Operazione non valida.")
        if any(v.get("last_release_id") == r["id"] for v in current.values()):
            require(mode == "pubblica-ora" and schedule(r), "Aggiornamento gia trasferito: attendi il deploy o riprova con pubblica-ora.")
            publish(r, schedule(r), current, tmp)
            return
        check_pages()
        plan = build_plan(r, inputs, current)
        for other in all_releases:
            if other["id"] != r["id"] and other["draft"] and (p := schedule(other)) and p["game"] == plan["game"]:
                raise ValueError("Esiste gia una release programmata per questo gioco: annullala prima.")
        if mode == "pubblica-ora":
            # Validate first using a local copy; publish only after validation.
            apply_plan(r, plan, current, tmp)
            set_schedule(r, plan)
            publish(release(r["id"]), plan, current, tmp, prepared=True)
        else:
            # Simulate the complete update in the disposable checkout. No commit/push.
            apply_plan(r, plan, current, tmp)
            if mode == "programma":
                set_schedule(r, plan)
                print("Programmata per:", dt.datetime.fromisoformat(plan["when"]).astimezone(ROME))
            else:
                print("Test riuscito: nessun file pubblicato e nessuna bozza modificata.")

def verify_installation():
    check_pages()
    releases()  # Verify API access without displaying or modifying private draft data.
    state = json.loads(STATE.read_text())
    for game, current in state.items():
        for p in current["patches"].values():
            path = Path(game) / p["path"]
            require(path.is_file() and path.stat().st_size == p["size"],
                    "Stato non allineato alla repository: " + str(path))
    print("Configurazione e accesso API verificati. Nessun aggiornamento pubblicato.")

if __name__ == "__main__":
    if sys.argv[1:] == ["--verify"]:
        verify_installation()
    else:
        main()
