# Godavari Sankranti 2027 Guide

## Connect Google Sheets

1. Open a private copy of the master spreadsheet. Choose **Share → General access → Restricted**. In **File → Settings**, choose India and the Kolkata time zone. Keep the four directory tabs named Places, Stays, Agencies and Food_Highlights.
2. **Everything in a published directory row is public**, including owner_email and custom columns. Use public business inboxes only. Move private information to separate tabs before deployment. Set status to HIDDEN to exclude an entry. Leads and Business_Requests stay private.
3. Choose **Extensions → Apps Script**, replace Code.gs with [the supplied script](google-apps-script/Code.gs) and save. Open **Project Settings**, set the time zone to Asia/Kolkata, then **Script Properties → Add script property**. Enter ADMIN_EMAIL and your alert address. Save. Keep existing sequence properties.
4. In **Editor**, select **setupAnalyticsTabs → Run**, authorize access and check the five tabs including Leads, Business_Requests and the three category views. The helper backs up the previous lead layout before migration. Edit only the master Leads tab. For the original starter workbook, also run **setupDirectory** once to import the additional guide rows and stay photo headers.
5. Fill in whatsapp_number with 10–12 digits and owner_email where available. Use direct HTTPS photo links or HYPERLINK cells. Stay photos use room_image_url and exterior_image_url with image_url as a legacy fallback. See [stay photos](STAY-PHOTOS.md) and [food and transport sources](BUSINESS-PHOTOS.md).

## Publish the endpoint

Choose **Deploy → New deployment → Select type → Web app**. Set **Execute as → Me** and **Who has access → Anyone**. Click **Deploy** and copy the URL ending in /exec. For upgrades choose **Deploy → Manage deployments → Edit → New version → Deploy** to keep the existing URL. Verify the four public tabs in a private browser window with ?fresh=1 appended. Normal reads can be cached for two minutes.

## Enable the three Google triggers

Open **Triggers → Add Trigger** for each row. Select **Head → Time-driven**, choose the schedule and click **Save**. Avoid duplicate triggers.

| Function | Schedule in India |
| --- | --- |
| checkUnansweredLeads | Hour timer → Every hour |
| sendCustomerVerificationChecks | Day timer → 7 pm to 8 pm |
| sendDailyAnalyticsDigest | Day timer → 8 pm to 9 pm |

Google runs these without your laptop within the selected windows. Free account mail and runtime quotas apply. Check **Executions** for failures. WhatsApp links prepare drafts for a person to send. CHECK_SENT means the admin received a follow-up task. Record YES or NO manually after a reply.

## Publish the website on Cloudflare Pages

1. Push the website folder to your Git repository. In Cloudflare choose **Workers & Pages → Create → Pages → Connect to Git** and select the repository.
2. Set the root to the folder containing package.json, build command to `npm run build` and output directory to `dist`. Set NODE_VERSION to 24 and VITE_APPS_SCRIPT_URL to the /exec URL. Optionally set VITE_GUIDE_EMAIL and VITE_GUIDE_WHATSAPP for public contact buttons. Choose **Save and Deploy**.
3. With test business contacts, submit an inquiry. Verify the same GDV number in the confirmation, Leads, the filtered view and both emails. Undo should leave the row unchanged. Confirming unavailability sets NEEDS_BACKUP and alerts the admin. Verify a question and business listing request in Business_Requests.

Enter the booking amount in Q and the commission percentage in R as a number such as 10 for 10%. S calculates the commission. Mark T as PAID to exclude it from outstanding totals. Daily totals use inquiry creation time. Food includes trips. Pending includes NEW, REMINDED and unresolved legacy replies.
