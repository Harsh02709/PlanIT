<!-- PlanIT by Harsh Khatri (@Harsh02709) -->

# Optional homepage traffic

The owner dashboard can request a daily report of opted-in homepage visits for the last seven days. It cannot identify a guest by name. Signed-in account activity is recorded separately in PlanIT. The report uses Google Analytics 4 and does not require a server key.

## Connect Google Analytics

1. In Firebase project settings, open **Integrations → Google Analytics**. Link the intended property. In [Google Analytics](https://analytics.google.com/), open **Admin → Data streams**, select the PlanIT Web stream and copy its measurement ID beginning with `G-`. Use a dedicated stream. Turn off enhanced measurement, user-provided data collection and advertising features for this use.
2. In **Admin → Property details**, copy the numeric property ID. The measurement ID and property ID serve different purposes.
3. In the same Google Cloud project used by Firebase Authentication, enable the [Google Analytics Data API](https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com). In **Google Auth Platform → Data Access**, configure the optional read-only scope `https://www.googleapis.com/auth/analytics.readonly`. If the OAuth app is in testing, add the owner as an authorized test user. Review Google’s consent and verification requirements for production before changing an existing OAuth app. Give the owner Google account at least Viewer access to the property. No other PlanIT users need Analytics permissions.
4. Set the public build variables `VITE_FIREBASE_MEASUREMENT_ID` and `VITE_GA_PROPERTY_ID` in **Settings → Secrets and variables → Actions → Variables**. Rebuild and publish through the normal release procedure. Never put a private key, OAuth secret or bearer token in a browser build.
5. Open the homepage over HTTPS with a clean URL. Select **Allow analytics** only if you agree. Check the stream in Google's Realtime report. In the PlanIT owner dashboard choose **Load report with Google** and approve read access with the same Google account. Check again after processing, which can take up to 48 hours.

## Scope and limitations

- Without a measurement ID, PlanIT shows no consent control and loads no tracking tag. Without the numeric property ID, the dashboard displays setup guidance. Both settings can be left blank.
- Analytics is off by default. Consent is local to this browser, site path and measurement ID. **Turn off analytics** removes the preference and the tab identifier and stops future collection. This cannot withdraw previously sent events. Do Not Track and Global Privacy Control take precedence.
- After opt-in the homepage requests a single page view in an isolated frame, with an empty referrer, the fixed homepage URL and a random per-tab ID. Google may process connection and device information and automatic session events. The tag has no access to the app’s forms, invitation URLs, navigation history, user profile or team content. PlanIT skips URLs with query parameters and skips workspace, sign-in and demo routes. See [Google's privacy information](https://policies.google.com/technologies/partner-sites).
- The report filters by the exact public homepage URL. Data from other sites and previews is excluded. Counts reflect reported browser IDs and views, not unique people. A returning visitor may have multiple IDs. Browser privacy settings, filtering, missing consent and delays can reduce coverage. Only days returned by Google are shown. General website access logs and past visitor identities cannot be reconstructed.
- The optional Google permission allows reading Analytics properties available to the signing account. PlanIT requests one report from the configured property. It requests fresh authorization on demand and does not save the Analytics access token. If reporting fails, check the browser pop-up permission, owner account, Analytics Viewer access, OAuth configuration and Data API status.
