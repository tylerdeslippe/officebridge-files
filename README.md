# Office Bridge File Manager — Deployment

## Option A: Deploy to Cloudflare Pages (recommended)

### Step 1: Push to GitHub
```bash
cd officebridge-files
git init
git add .
git commit -m "Office Bridge File Manager"
git remote add origin https://github.com/YOUR_USERNAME/officebridge-files.git
git push -u origin main
```

### Step 2: Connect to Cloudflare Pages
1. Go to **dash.cloudflare.com** → Pages → Create a project
2. Connect your GitHub account
3. Select the **officebridge-files** repo
4. Build settings:
   - **Framework preset**: None
   - **Build command**: `npm install && npm run build`
   - **Build output directory**: `dist`
5. Click **Save and Deploy**

### Step 3: Custom domain (optional)
1. After deploy, go to the project → Custom domains
2. Add `files.officebridge.app`
3. Cloudflare auto-provisions SSL

Your file manager is now live at `files.officebridge.app`

---

## Option B: Run locally
```bash
cd officebridge-files
npm install
npm run dev
```
Opens at http://localhost:5173

---

## How it works

- Login uses your Supabase email/password (same as the app)
- Projects load from `projects` table
- Documents load from `plan_documents` table
- Upload creates a record in Supabase
- Delete/move/supersede update Supabase directly
- R2 file upload not wired yet — records only for now

## To add R2 file upload

You'll need a Cloudflare Worker as a proxy (the browser can't do
AWS Signature V4 signing securely). The worker would:
1. Accept a file from the browser
2. Sign the upload request with your R2 credentials
3. Upload to R2
4. Return the public URL

This keeps your R2 secret key on the server, not in the browser.
