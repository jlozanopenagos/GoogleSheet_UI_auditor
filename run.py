"""
run.py — Unified launcher for GoogleSheet_UI_auditor with startup dependency verification.
"""

from __future__ import annotations

import argparse
import importlib.util
import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path
from typing import Any, Callable, Optional

# Ensure backend directory is in sys.path
root_dir = Path(__file__).resolve().parent
backend_dir = root_dir / "backend"
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

# Required runtime dependencies: ((candidate import module names), pip package name)
REQUIRED_DEPENDENCIES: list[tuple[tuple[str, ...], str]] = [
    (("fastapi",), "fastapi"),
    (("uvicorn",), "uvicorn"),
    (("requests",), "requests"),
    (("pydantic",), "pydantic"),
    (("dotenv",), "python-dotenv"),
    (("googleapiclient",), "google-api-python-client"),
    (("google.oauth2",), "google-auth"),
    (("google_auth_oauthlib",), "google-auth-oauthlib"),
    (("google_auth_httplib2",), "google-auth-httplib2"),
    (("PIL",), "Pillow"),
    (("python_multipart", "multipart"), "python-multipart"),
]


def _safe_find_spec(module_name: str, spec_finder: Callable[[str], Any]) -> Any:
    """Resolve a module spec cleanly even if its parent package is absent."""
    try:
        return spec_finder(module_name)
    except (ModuleNotFoundError, ImportError):
        return None


def find_missing_dependencies(
    spec_finder: Callable[[str], Any] = importlib.util.find_spec,
) -> list[str]:
    """Return pip package names for any required dependencies missing from the active Python env."""
    missing: list[str] = []
    for candidate_modules, pip_name in REQUIRED_DEPENDENCIES:
        if not any(_safe_find_spec(mod, spec_finder) is not None for mod in candidate_modules):
            missing.append(pip_name)
    return missing


def ensure_dependencies(requirements_file: Path, auto_install: bool = False) -> bool:
    """Verify runtime dependencies are installed, optionally auto-installing via pip."""
    missing = find_missing_dependencies()
    if not missing:
        print(f"[OK] Dependency check passed ({len(REQUIRED_DEPENDENCIES)}/{len(REQUIRED_DEPENDENCIES)} packages installed in {sys.executable}).")
        return True

    if auto_install and requirements_file.is_file():
        print(f"[*] Missing packages detected: {', '.join(missing)}")
        print(f"[*] Installing dependencies from {requirements_file} into {sys.executable}...")
        try:
            subprocess.check_call([sys.executable, "-m", "pip", "install", "-r", str(requirements_file)])
        except subprocess.CalledProcessError as exc:
            print(f"[ERROR] pip install exited with code {exc.returncode}.")
            return False

        remaining = find_missing_dependencies()
        if not remaining:
            print("[OK] All missing dependencies installed successfully.")
            return True
        missing = remaining

    print("=" * 65)
    print("  [MISSING DEPENDENCIES] Cannot start GoogleSheet_UI_auditor")
    print(f"  Active Python: {sys.executable}")
    print(f"  Missing packages ({len(missing)}): {', '.join(missing)}")
    print("-" * 65)
    print("  To fix, run one of:")
    print(f"    \"{sys.executable}\" -m pip install -r \"{requirements_file}\"")
    print("    py run.py --install-deps")
    print("=" * 65)
    return False


def main() -> None:
    parser = argparse.ArgumentParser(description="Launch GoogleSheet_UI_auditor")
    parser.add_argument("--host", default=None, help="Bind host (default from config/settings: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=None, help="Bind port (default from config/settings: 8005)")
    parser.add_argument("--no-browser", action="store_true", help="Do not automatically open browser")
    parser.add_argument("--reload", action="store_true", help="Enable uvicorn auto-reload")
    parser.add_argument("--install-deps", action="store_true", help="Automatically install missing pip dependencies")
    parser.add_argument("--check-only", action="store_true", help="Verify runtime dependencies and exit")
    args = parser.parse_args()

    requirements_file = root_dir / "requirements.txt"
    if not ensure_dependencies(requirements_file, auto_install=args.install_deps):
        sys.exit(1)

    if args.check_only:
        sys.exit(0)

    # Auto-initialize .env from .env.example if missing
    env_file = root_dir / ".env"
    env_example = root_dir / ".env.example"
    if not env_file.exists() and env_example.exists():
        shutil.copy(env_example, env_file)
        print("[*] Initialized .env from .env.example")

    # Import runtime server & settings only after dependency verification passes
    # pyrefly: ignore[missing-import]
    import uvicorn
    # pyrefly: ignore[missing-import]
    from app.core.config import settings

    host: str = args.host or settings.host
    port: int = args.port if args.port is not None else settings.port
    url = f"http://{host}:{port}"

    print("=" * 65)
    print("  GoogleSheet_UI_auditor — Management Studio (v1.0.0)")
    print(f"  Listening at: {url}")
    print("=" * 65)

    if not args.no_browser:
        def open_browser() -> None:
            time.sleep(1.2)
            try:
                webbrowser.open(url)
            except Exception:
                pass

        threading.Thread(target=open_browser, daemon=True).start()

    uvicorn.run("main:app", host=host, port=port, reload=args.reload, app_dir=str(backend_dir))


if __name__ == "__main__":
    main()
