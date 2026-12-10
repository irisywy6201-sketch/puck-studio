"""Creates the demo project on first start so the studio isn't empty.

The demo is an exported project file (fixtures/demo.puck.json): its pages link to each other
(sidebar menu, buttons, table rows), so clicking around the preview works. Edit it by changing the
project in the studio and exporting it again.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path

from . import store

log = logging.getLogger("puck-studio.seed")

DEMO_FILE = Path(__file__).parent / "fixtures" / "demo.puck.json"


def seed_if_empty() -> None:
    if store.list_projects():
        return
    bundle = json.loads(DEMO_FILE.read_text(encoding="utf-8"))
    project = store.import_project(bundle, author="system")
    log.warning("Seeded demo project %s", project["id"])
