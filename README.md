<p align="center">
  <img src="public/icon.png" width="72" height="72" alt="FitTrack logo">
</p>

<h1 align="center">FitTrack</h1>

<p align="center">
  A mobile-first journal for meals, strength training, and the things you want to get done tomorrow.
</p>

<p align="center">
  <a href="https://fittrack-three-rouge.vercel.app/"><strong>Open FitTrack</strong></a>
  &nbsp;·&nbsp;
  <a href="#run-locally">Run locally</a>
  &nbsp;·&nbsp;
  <a href="#deployment">Deployment</a>
</p>

<p align="center">
  <img src="docs/fittrack-overview.png" width="960" alt="FitTrack overview with calories remaining, daily macro targets, and a sample journal of meals and strength exercises">
</p>

## What you can track

| Area | What you can do |
| --- | --- |
| **Meals** | Take a meal photo, describe what you ate, scan a nutrition label, or enter the values yourself. See calories and macros on each entry, with fiber, vitamins, and minerals one tap away. |
| **Strength training** | Pick a popular exercise or enter your own. Reuse your last session’s weights and reps, then adjust each set in kg or lb. |
| **Daily nutrition** | See calories remaining and progress toward protein, carb, and fat targets. Set your goal to gain, maintain, or lose weight, or enter a target yourself. |
| **To-dos** | Plan for tomorrow and check off tasks as you go. To-do dates are independent of the food and workout journal. |

**On iPhone** Open [FitTrack](https://fittrack-three-rouge.vercel.app/) in Safari, then choose **Share → Add to Home Screen**. Sign in with the same account across devices to access your hosted journal.

## How nutrition works

- Meal scans estimate the food and portion from the photo or description. FitTrack looks up matched foods in [USDA FoodData Central](https://fdc.nal.usda.gov/) and marks estimated values. Missing nutrient values stay blank.
- For packaged food, scan the nutrition label, review the extracted values, and enter how much you ate.
- Automatic calorie targets use the [Mifflin–St Jeor equation](https://pubmed.ncbi.nlm.nih.gov/2305711/). Micronutrient targets use [adult Dietary Reference Intakes](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables.html).
- Photos and meal descriptions used for scanning are sent to the configured provider for analysis. The hosted journal stores the entries you save. Deployments with progress-photo storage can also save photos you explicitly upload. Sharing for model training requires a separate opt-in.

## Run locally

Install **Node.js 22 or later**. From the project folder, run:

```sh
npm ci
npm start
```

Open [localhost:3000](http://localhost:3000/). Manual logging works right away, and the local journal stays in that browser.

To enable meal and label scans or food lookup, copy [`.env.example`](.env.example) to `.env` and fill in the settings you need. Restart the server afterward.

| Setting | Purpose |
| --- | --- |
| `USDA_API_KEY` | Enables food lookup through FoodData Central. |
| `OPENROUTER_API_KEY` and `VISION_MODEL` | Enable photo, label, and text analysis through OpenRouter. |
| `GROQ_API_KEY`, `GROQ_VISION_MODEL`, and `GROQ_TEXT_MODEL` | Configure Groq for analysis or as a fallback. |
| `FITTRACK_PRIMARY_PROVIDER` | Chooses which configured analysis provider FitTrack tries first. |

<details>
<summary>Use the Indian recipe catalog locally</summary>

Download the 2024.11 workbook from the [Indian Nutrient Databank](https://www.anuvaad.org.in/indian-nutrient-databank/) and import it with Python.

```sh
python scripts/import-indian-recipes.py SOURCE.xlsx .wrangler/indb/catalog.json
```

The local Node server picks up the catalog on restart. For the local Cloudflare preview, use `npm run build:local-recipes`. The standard deployment build excludes the catalog.

</details>

## Deployment

**Vercel** serves the web interface. **Cloudflare Workers** handle requests and use **D1** to store journals. **Clerk** provides sign-in. **R2** is optional for saved progress photos.

1. Create a Cloudflare D1 database named `fittrack-journal` and configure your Clerk instance. Set `CLOUDFLARE_D1_ID`, `CLERK_PUBLISHABLE_KEY`, and `CLERK_ISSUER` in `.env`. Set `CLOUDFLARE_R2_BUCKET` only if you use a private progress-photo bucket.
2. Build and configure the Worker, then apply the database migrations.

   ```sh
   npm run build
   npm run cloud:config
   npx wrangler d1 migrations apply JOURNAL_DB --remote --config wrangler.generated.json
   ```

3. Set `CLERK_JWT_KEY`, `USDA_API_KEY`, and your configured analysis provider keys as Worker secrets. Deploy with `npx wrangler deploy --config wrangler.generated.json`.
4. Import the repository into Vercel. [`vercel.json`](vercel.json) sets the build command, output directory, and API destination. Update the destination if you use a different Worker.
5. Set `FITTRACK_WEB_ORIGIN` in the Worker’s `.env` to the exact production Vercel origin, without a trailing slash. Run `npm run cloud:config` and redeploy the Worker. Sign in at the stable Vercel URL to verify journal access.

## Checks

```sh
npm run check
node --test test/*.test.js
npm run build:vercel
```
