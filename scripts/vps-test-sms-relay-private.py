#!/usr/bin/env python3
"""Test SMS send via private relay with correct username VWCO1G (letter O)."""
import base64
import json
import urllib.request

USER = "VWCO1G"
PASS = "klybo3prjltawd"
DEVICE = "FPzvJMak1dHePQrnygBYV"
PHONE = "+254727104185"
URL = "http://127.0.0.1:8081/api/3rdparty/v1/messages"

payload = {
    "textMessage": {"text": "IMIS SMS test — relay auth fixed (VWCO1G)."},
    "phoneNumbers": [PHONE],
    "deviceId": DEVICE,
    "simNumber": 2,
}

auth = base64.b64encode(f"{USER}:{PASS}".encode()).decode()
req = urllib.request.Request(
    URL,
    data=json.dumps(payload).encode(),
    headers={"Content-Type": "application/json", "Authorization": f"Basic {auth}"},
    method="POST",
)

try:
    with urllib.request.urlopen(req, timeout=20) as resp:
        print(f"HTTP {resp.status}")
        print(resp.read().decode())
except urllib.error.HTTPError as e:
    print(f"HTTP {e.code}")
    print(e.read().decode())
