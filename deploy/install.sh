#!/usr/bin/env bash
# Install or update the Mizaj Telegram bot on a Debian/Ubuntu host.
# The bot token and database URL must already exist in /etc/mizaj-bot/bot.env.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/mizaj-bot}"
ENV_FILE="${ENV_FILE:-/etc/mizaj-bot/bot.env}"
REPO_URL="${REPO_URL:-https://github.com/AliToudji/Mizaj.git}"
BRANCH="${BRANCH:-main}"
SERVICE_FILE="/etc/systemd/system/mizaj-bot.service"

if [[ "${EUID}" -ne 0 ]]; then
    echo "Run this script as root." >&2
    exit 1
fi

if ! command -v python3 >/dev/null 2>&1; then
    echo "python3 is required." >&2
    exit 1
fi

if ! python3 -m ensurepip --version >/dev/null 2>&1; then
    echo "python3-venv is required. Install it with: apt-get install -y python3-venv" >&2
    exit 1
fi

if [[ ! -f "${ENV_FILE}" ]]; then
    echo "Missing ${ENV_FILE}." >&2
    echo "Create it from docs/telegram-bot.md, set mode 600, then rerun." >&2
    exit 1
fi

if [[ -e "${APP_DIR}" && ! -d "${APP_DIR}/.git" ]]; then
    echo "${APP_DIR} exists but is not a git checkout." >&2
    exit 1
fi

if [[ -d "${APP_DIR}/.git" ]]; then
    git -C "${APP_DIR}" fetch --prune origin
    git -C "${APP_DIR}" checkout "${BRANCH}"
    git -C "${APP_DIR}" pull --ff-only origin "${BRANCH}"
else
    mkdir -p "$(dirname "${APP_DIR}")"
    git clone --branch "${BRANCH}" "${REPO_URL}" "${APP_DIR}"
fi

if [[ ! -x "${APP_DIR}/.venv/bin/python" ]]; then
    python3 -m venv "${APP_DIR}/.venv"
fi

"${APP_DIR}/.venv/bin/python" -m pip install --quiet --upgrade pip
"${APP_DIR}/.venv/bin/python" -m pip install --quiet -r "${APP_DIR}/requirements.txt"

install -m 0644 "${APP_DIR}/deploy/mizaj-bot.service" "${SERVICE_FILE}"
systemctl daemon-reload
systemctl enable mizaj-bot.service
systemctl restart mizaj-bot.service

sleep 2
systemctl --no-pager --full status mizaj-bot.service || true
