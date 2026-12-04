#!/usr/bin/env python3
"""Rebuild the illustrated, token-safe MCP setup video and site assets."""

from pathlib import Path
import runpy

renderer = Path(__file__).resolve().parents[1] / "artifacts/mcp-setup-tutorial/render_tutorial.py"
runpy.run_path(str(renderer), run_name="__main__")
