#!/bin/bash
set -e
cd "$(dirname "$0")"
if [ ! -x .venv/bin/python ]; then echo "Skapa först separat Python-miljö enligt README."; exit 1; fi
exec .venv/bin/python JUMP-Plugin70.py
