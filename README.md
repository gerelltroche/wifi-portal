# WiFi Portal — UniFi External Captive Portal

Custom guest WiFi login page for UniFi networks. Runs as a Docker container.

## What It Does

When a guest connects to your UniFi guest network, the UDM redirects them to this portal. They see a themed login page, accept the house rules, and click connect. The server calls the UniFi Controller API to authorize their MAC address, then redirects them to their original URL.

## Setup

### 1. Clone the Repo

```bash
git clone <your-repo-url> wifi-portal
cd wifi-portal
```

### 2. Add Your Face

Drop your photo as `face.jpg` in the project root. It gets base64-encoded at startup and served to the portal page.

### 3. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your UDM Pro IP, UniFi controller credentials, and desired port:

```
UNIFI_HOST=192.168.1.1
UNIFI_USERNAME=admin
UNIFI_PASSWORD=your_password_here
PORTAL_PORT=8880
```

### 4. Run It

```bash
docker compose up -d
```

That's it. The container will auto-restart with Docker Desktop. Visit `http://localhost:8880` to confirm the portal loads.

### 5. Configure UDM External Portal

1. Open the UniFi Network app → **Settings** → **WiFi** → select your guest network
2. Under **Guest Portal**, set the type to **External Portal Server**
3. Set the portal URL to: `http://<host-ip>:8880`
4. The UDM will append query parameters (`id`, `ap`, `url`) when redirecting guests

## Managing the Container

```bash
# View logs
docker compose logs -f

# Restart after config changes
docker compose up -d --build

# Stop
docker compose down
```

## Project Structure

```
wifi-portal/
├── server.js            # Express server + UniFi auth logic
├── public/
│   └── index.html       # Portal page (cyberpunk theme)
├── face.jpg             # Your photo (add this yourself)
├── Dockerfile
├── docker-compose.yml
├── .env.example         # Environment config template
├── .env                 # Your actual config (git-ignored)
├── package.json
└── README.md
```

## Troubleshooting

- **"face.jpg not found"** — Add your photo to the project root. It's mounted into the container as a volume.
- **UniFi login fails** — Verify credentials, ensure the container can reach the UDM IP, check that the UDM accepts API logins (local user, not cloud-only)
- **Guests aren't redirected** — Confirm the UDM guest portal is set to External Portal and points to your host's IP and port
- **Self-signed cert errors** — Handled automatically (the server skips TLS verification for the UniFi API)
