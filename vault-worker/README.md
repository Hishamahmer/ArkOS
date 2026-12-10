# ArkOS Activation & Pro Drops Vault (Free $0/Month Setup Guide)

This free **Cloudflare Worker** powers TWO things for **ArkOS** at **$0/month**:

1. **n8n-Style Free Open-Source Activation + Email List Capture:**
   - Every new ArkOS install starts locked behind the **Activate ArkOS** screen.
   - Users enter their email (or click **Continue with Google / Gmail**) → the worker saves them into your **Cloudflare KV** list (and optionally your **Resend Audience** or **n8n / Beehiiv / Loops webhook**), signs a lifetime **`ARKOS-FREE-...`** license key, and emails it automatically via **Resend** (free: 3,000 emails/month).
   - Export your entire email list anytime as CSV or JSON via `GET /v1/admin/subscribers?format=csv` to announce new releases and Pro drops.
2. **ArkOS Pro ($29/month) — 30-Day Early-Access Drops:**
   - New templates, skills, and trending styles live in your **private** GitHub repo (`Hishamahmer/ArkOS-Pro-Drops`).
   - **Days 0–29:** Only **ArkOS Pro ($29/month)** subscribers (Polar.sh or Lemon Squeezy) can download and install them.
   - **Day 30+:** Automatically unlocks free for every Community user — zero manual work!

---

## 5-Minute Setup

### Step 1: Create Your Private Drops Repo on GitHub
1. Create a **Private** GitHub repo named `ArkOS-Pro-Drops`.
2. Copy `sample-private-repo/catalog.json` and `sample-private-repo/drops/` into it.
3. Create a GitHub **Fine-Grained Personal Access Token** (`Contents: Read-only`) scoped only to `ArkOS-Pro-Drops`.

### Step 2: Set Up Resend (Free Automatic License Emails)
1. Create a free account at [resend.com](https://resend.com) (3,000 emails/month free).
2. Create an API key + optional **Audience** (for emailing users when you drop new templates or releases).

### Step 3: Set Up ArkOS Pro ($29/month) on Polar.sh or Lemon Squeezy
- **Polar.sh:** Create a **$29/month** recurring product with the **License Keys** benefit; copy your Checkout Link & Organization ID.
- **Lemon Squeezy:** Create a **$29/month** subscription with **Generate License Keys** enabled; copy your Checkout URL.

### Step 4: Deploy the Free Cloudflare Worker
```powershell
cd vault-worker
npm install
npx wrangler login
npx wrangler kv namespace create USERS_KV
```
Uncomment `[[kv_namespaces]]` in `wrangler.toml`, paste the KV `id`, fill `[vars]`, then set your encrypted secrets and deploy:

```powershell
npx wrangler secret put LICENSE_SIGNING_SECRET
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put ADMIN_API_KEY
# Optional — enables 1-click "Continue with Google (Gmail)" login:
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
# Deploy!
npx wrangler deploy
```

### Step 5: Connect ArkOS & Export Subscribers Anytime
- Paste your live worker URL (`https://arkos-drops-vault.<you>.workers.dev`) into `DEFAULT_CONFIG.vaultUrl` in `server/src/providers/proDrops.ts` (or in **Settings → Plan & Pro Drops** while testing locally).
- Export all captured emails as CSV anytime:
  ```powershell
  curl -H "Authorization: Bearer YOUR_ADMIN_API_KEY" "https://arkos-drops-vault.<you>.workers.dev/v1/admin/subscribers?format=csv" -o arkos-users.csv
  ```
