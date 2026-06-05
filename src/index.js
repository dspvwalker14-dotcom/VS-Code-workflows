import cron from 'node-cron';
import axios from 'axios';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';

dotenv.config();
dayjs.extend(utc);

const {
  JIRA_BASE_URL,
  JIRA_EMAIL,
  JIRA_API_TOKEN,
  JIRA_JQL,
  REPORT_TO_EMAIL,
  EMAIL_FROM,
  SMTP_HOST,
  SMTP_PORT,
  SMTP_SECURE = 'false',
  SMTP_USER,
  SMTP_PASS,
  CRON_SCHEDULE = '0 9 * * *',
  CRON_TIMEZONE = 'UTC',
  ISSUE_AGE_DAYS = '5',
  MAX_RESULTS = '500'
} = process.env;

function requireEnv(name) {
  if (!process.env[name]) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
}

function validateConfig() {
  requireEnv('JIRA_BASE_URL');
  requireEnv('JIRA_EMAIL');
  requireEnv('JIRA_API_TOKEN');
  requireEnv('REPORT_TO_EMAIL');
  requireEnv('EMAIL_FROM');
  requireEnv('SMTP_HOST');
  requireEnv('SMTP_PORT');
  requireEnv('SMTP_USER');
  requireEnv('SMTP_PASS');
}

function buildJql() {
  if (JIRA_JQL && JIRA_JQL.trim().length > 0) {
    return JIRA_JQL.trim();
  }

  const age = parseInt(ISSUE_AGE_DAYS, 10);
  return `updated <= -${age}d ORDER BY updated ASC`;
}

async function fetchIssues() {
  const jql = buildJql();
  const url = `${JIRA_BASE_URL.replace(/\/$/, '')}/rest/api/2/search`;

  const response = await axios.post(
    url,
    {
      jql,
      maxResults: parseInt(MAX_RESULTS, 10),
      fields: ['key', 'summary', 'status', 'assignee', 'created', 'updated', 'priority', 'issuetype']
    },
    {
      auth: {
        username: JIRA_EMAIL,
        password: JIRA_API_TOKEN
      },
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    }
  );

  return response.data.issues || [];
}

function buildEmailContent(issues) {
  if (issues.length === 0) {
    return {
      subject: `Jira report: no tickets older than ${ISSUE_AGE_DAYS} days`,
      text: `No Jira issues were found that match the configured filter for tickets older than ${ISSUE_AGE_DAYS} days.`,
      html: `<p>No Jira issues were found that match the configured filter for tickets older than ${ISSUE_AGE_DAYS} days.</p>`
    };
  }

  const rows = issues.map(issue => {
    const status = issue.fields.status?.name || 'Unknown';
    const assignee = issue.fields.assignee?.displayName || 'Unassigned';
    const created = issue.fields.created ? dayjs(issue.fields.created).format('YYYY-MM-DD') : 'N/A';
    const updated = issue.fields.updated ? dayjs(issue.fields.updated).format('YYYY-MM-DD') : 'N/A';
    const priority = issue.fields.priority?.name || 'N/A';
    const issueType = issue.fields.issuetype?.name || 'N/A';

    return `
      <tr>
        <td><a href="${JIRA_BASE_URL.replace(/\/$/, '')}/browse/${issue.key}">${issue.key}</a></td>
        <td>${issue.fields.summary || ''}</td>
        <td>${issueType}</td>
        <td>${status}</td>
        <td>${assignee}</td>
        <td>${priority}</td>
        <td>${created}</td>
        <td>${updated}</td>
      </tr>`;
  }).join('');

  const html = `
    <p>Jira report for tickets older than ${ISSUE_AGE_DAYS} days.</p>
    <table border="1" cellpadding="6" cellspacing="0" style="border-collapse: collapse;">
      <thead>
        <tr>
          <th>Key</th>
          <th>Summary</th>
          <th>Type</th>
          <th>Status</th>
          <th>Assignee</th>
          <th>Priority</th>
          <th>Created</th>
          <th>Updated</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>`;

  return {
    subject: `Jira report: ${issues.length} ticket(s) older than ${ISSUE_AGE_DAYS} days`,
    text: `Found ${issues.length} Jira ticket(s) older than ${ISSUE_AGE_DAYS} days. See the HTML version of this message for details.`,
    html
  };
}

function createTransporter() {
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT, 10),
    secure: SMTP_SECURE.toLowerCase() === 'true',
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS
    }
  });
}

async function sendReport() {
  validateConfig();

  console.log(`[${new Date().toISOString()}] Fetching Jira issues...`);
  const issues = await fetchIssues();
  const { subject, text, html } = buildEmailContent(issues);

  const transporter = createTransporter();
  await transporter.sendMail({
    from: EMAIL_FROM,
    to: REPORT_TO_EMAIL,
    subject,
    text,
    html
  });

  console.log(`[${new Date().toISOString()}] Report sent to ${REPORT_TO_EMAIL}. Issues found: ${issues.length}`);
}

function scheduleReport() {
  console.log(`Scheduling daily Jira report at '${CRON_SCHEDULE}' (${CRON_TIMEZONE})`);

  cron.schedule(
    CRON_SCHEDULE,
    async () => {
      try {
        await sendReport();
      } catch (error) {
        console.error('Failed to send scheduled report:', error);
      }
    },
    {
      timezone: CRON_TIMEZONE
    }
  );
}

async function main() {
  if (process.argv.includes('--once')) {
    await sendReport();
    process.exit(0);
  }

  scheduleReport();
}

main().catch(error => {
  console.error('Automation failed:', error);
  process.exit(1);
});
