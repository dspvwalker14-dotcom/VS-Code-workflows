# Jira Daily Report Automation

This project sends a Jira ticket report every day at 9am via email.
It queries Jira for tickets older than 5 days and sends the result to `victoria.walker@relexsolutions.com`.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the example environment file:

   ```bash
   cp .env.example .env
   ```

3. Update `.env` with your Jira and SMTP settings.

4. Run once to verify the report:

   ```bash
   npm run send-report
   ```

5. Start the scheduler:

   ```bash
   npm start
   ```

## Customization

- Use `JIRA_JQL` to override the query and match your dashboard filter.
- Change `CRON_SCHEDULE` to a different schedule.
- Set `CRON_TIMEZONE` to your local timezone, e.g. `America/New_York`.
- Adjust `ISSUE_AGE_DAYS` to use a different age threshold.

## Notes

- Jira cloud authentication uses email and API token.
- The scheduler runs in the same timezone as the host unless `CRON_TIMEZONE` is set.
