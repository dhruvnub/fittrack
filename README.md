# FitTrack

FitTrack is a single-user journal for meals and strength training. It runs on your PC and opens in Safari on your iPhone.

## Phase 1 — Open the app

1. Install Node.js 22 or newer and open a terminal in the FitTrack folder.
2. Run `npm ci`, then `npm start`. Open the printed localhost address on the PC.
3. On your iPhone, join the same local network as the PC. Open the printed network address for the PC's Ethernet or Wi-Fi connection in Safari.
4. In Safari, tap **Share → Add to Home Screen**, turn on **Open as Web App** if offered, and tap **Add**.

Keep the PC and server running for the local network preview. Windows Firewall may need to allow Node.js on private networks if the phone cannot connect. The current LAN address uses HTTP. Offline loading needs HTTPS on the iPhone.

Entries are stored in the browser or Home Screen app on the device where you log them. They do not sync across devices, browsers, or server addresses.

For use away from your home network, open the private hosted FitTrack address and sign in with the owning ChatGPT account. After the hosted app caches its files, workouts and manual food logging can run offline. Photo analysis and USDA lookups need an internet connection.

## Plan tomorrow

Open **To-do**, choose **Tomorrow**, and add your tasks. On the next day, select **Today** to see the list and tick off completed items. To-do dates are independent of the food and workout date picker. Tasks are kept on the device.

## Personalize Today

Set up your profile with sex, current bodyweight, and your goal, or edit it later from **Profile**. Choose **Automatic estimate** and enter your age, height, and usual activity, including workouts. FitTrack estimates maintenance using [Mifflin–St Jeor](https://pubmed.ncbi.nlm.nih.gov/2305711/) and an activity multiplier, then applies the selected goal. The estimate recalculates when you change profile details. You can enter your own calorie target or skip it. Profile data is stored on this device.

**Today** shows the selected day's intake alongside your current targets. Protein, carbs, and fat recalculate from the calorie target using a 20%, 50%, and 30% split by calories. Fiber, vitamins, and minerals use [adult Dietary Reference Intakes](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables.html) based on age and sex. Sodium is shown as a limit. The folate goal uses dietary folate equivalents (DFE). Saved total folate values appear on a separate row.

## Phase 2 — Log food and workouts

- **Food** records a food name, optional grams, calories, protein, carbs, fat, fiber, and selected vitamins and minerals. Enter nutrient values for the portion eaten. A blank value is unknown, while an entered zero counts as zero.
- **Workouts** records exercises with individual weight and rep counts for each set. Pick an exercise template or enter your own name. A new template fills three sets with starter reps. Selecting an exercise you've logged before fills its most recent sets, weights, and unit. Adjust the fields, add or remove sets, and save. Enter zero weight for bodyweight sets.
- **Overview** shows nutrition totals and the journal for the selected date. Edit or delete entries from their respective logs.

## Phase 3 — Enable meal analysis and food lookup

Copy `.env.example` to `.env` and set the values locally. Leave the file outside version control.

| Variable | Purpose |
| --- | --- |
| `OPENROUTER_API_KEY` | Enables the photo request together with the model |
| `VISION_MODEL` | Defaults to `particle-ai/particle-1:free` in the example file. You can use another OpenRouter model that accepts images. |
| `USDA_API_KEY` | Enables USDA FoodData Central food lookup |
| `PORT` | Defaults to 3000 |

Restart the app after editing `.env`. Open **Food**, take or upload a meal photo, and select a suggestion. Review the estimated grams and adjust the nutrient fields if needed. The server sends the photo and any meal details to OpenRouter for analysis. When the configured model ends in `:free`, OpenRouter can try other free image models if that model is unavailable. The backups share the same OpenRouter account quota. Manual entry remains available without either integration.

Tap **Log all scanned foods** to save the remaining photo suggestions in one step with estimated serving weights. FitTrack uses USDA food matches or estimates likely recipes using USDA ingredient data. A recipe nutrient is available only when each ingredient has a value for it. FitTrack leaves unsupported nutrients blank and withholds earlier AI-generated values and incomplete recipe estimates from the daily totals. Use **Review** to enter and confirm a measured serving weight. For packaged foods, you can enter values from the label for the portion you ate.

If you skipped the photo, open **Food**, choose **Write it**, and tap **Find foods** after typing what you ate. Include weights, counts, or serving sizes when you know them. Review the portions or tap **Save all foods** to save the results to the selected date.

For packaged foods, choose **Scan label** and take or upload a photo of the nutrition panel. FitTrack copies one column from the label. Check the values and the amount they are for, enter the amount you ate, and save. Unlisted values stay blank. Label scanning shares the photo with the same service as meal photos.

Provider documentation for [OpenRouter image inputs](https://openrouter.ai/blog/tutorials/send-image-to-llm/) and [USDA FoodData Central keys](https://fdc.nal.usda.gov/api-guide/).

## Indian recipe references in the local preview

The local recipe build uses Anuvaad Solutions’ Indian Nutrient Databank. It provides per-100 g estimates for standard recipes. The app preserves preparation and variety when matching a dish and shows the recipe source. Unreported nutrients and values with incompatible units remain unavailable. See the [Indian Nutrient Databank](https://www.anuvaad.org.in/indian-nutrient-databank/) and its [methodology](https://www.anuvaad.org.in/methodology/).

Download the official Anuvaad INDB 2024.11 workbook from the databank and run `python scripts/import-indian-recipes.py SOURCE.xlsx .wrangler/indb/catalog.json`. Use `npm run build:local-recipes` for the signed-in local Worker preview. The ordinary Node server loads that local catalog when it starts. The workbook and generated catalog stay in the ignored local directory, and the standard deployment build excludes the catalog.

## Standalone Cloudflare deployment

1. Create a Clerk application for the intended FitTrack origin. Set its publishable key and HTTPS issuer in `.env` as `CLERK_PUBLISHABLE_KEY` and `CLERK_ISSUER`. Keep the JWT verification key out of source control.
2. Sign in with Wrangler, create a D1 database named `fittrack-journal`, and set `CLOUDFLARE_D1_ID` in `.env`. For deployment without R2, leave `CLOUDFLARE_R2_BUCKET` empty. Meal and nutrition-label scans still work with a configured analysis provider. To enable the saved progress-photo journal and assessments, create a private R2 bucket and set `CLOUDFLARE_R2_BUCKET` to its name. Use separate storage for testing.
3. Run `npm run build` and `npm run cloud:config`. Apply the schema with `npx wrangler d1 migrations apply JOURNAL_DB --remote --config wrangler.generated.json`.
4. Set Worker secrets for `CLERK_JWT_KEY`, `USDA_API_KEY`, and the provider keys you intend to use. Set both `OPENROUTER_API_KEY` and `GROQ_API_KEY` for cross-provider fallback. `FITTRACK_OWNER_ID` is optional and enables the owner training view for the specified Clerk user ID. Keep R2 private if enabled.
5. Deploy with `npx wrangler deploy --config wrangler.generated.json`. Verify Clerk sign-in with the actual Worker origin and test journal sync and photo isolation using two accounts before inviting users.

The existing private Site and the standalone deployment use separate storage. In the account screen, users can import entries already saved on that browser origin or select a FitTrack journal file they previously saved. There is no Backup tab. If moving to a new origin without an existing file, arrange data transfer from the original origin before switching.

The account screen gives the configured owner access to contributions users explicitly share for training. They can review shared inputs and results and view contributed images. Model training itself runs outside FitTrack. Users can withdraw contributions from the app’s training view. Physique reviews and training contributions have separate choices at upload.

## Vercel frontend

Vercel builds the website with `npm run build:vercel` and routes `/api/` requests to the existing Cloudflare Worker through `vercel.json`. The Worker keeps the Clerk configuration, provider keys, and D1 journals. Vercel does not require copies of those secrets.

1. Import the GitHub repository into Vercel as a project. The repository supplies the build command, output folder, and API rewrite. Update the rewrite destination if using a different Worker.
2. Set `FITTRACK_WEB_ORIGIN` to the project's exact production HTTPS origin in the Worker's local `.env`, with no path or trailing slash. Regenerate the Wrangler config and redeploy the Worker. Alternatively set the variable on the Worker in Cloudflare, then include it in the generated config before subsequent deployments.
3. Open the stable Vercel URL and use the same Clerk account to see the same cloud journal. Per-deployment preview URLs can load the frontend but need their own backend and allowed origin to test authenticated requests.
