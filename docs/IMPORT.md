# Import & Plan

Open **Import & Plan**, select an active project you manage, then choose an entry method.

- **Create manually** opens quick paste. Enter a title per line. Blank lines are skipped and duplicate titles are flagged. Choose **Preview** to edit individual rows or set the same assignee, priority and dates for everyone.
- **Import CSV** takes a UTF-8 CSV file or raw CSV text. Drop the file, use **Choose file**, or paste the complete CSV including its header. **Download blank template** provides the header alone.
- **Plan with a prompt** builds text for a planning tool of your choice. Enter the goal, scope, dates and available people. Edit aliases, roles, skills and hours. Check the text before copying. Avoid private or sensitive information. Names require explicit opt-in. If clipboard access fails, copy the selected text manually. Plan-IT never sends this prompt or calls an external generator.

Choose **Bring back CSV** while the prompt remains open so the current aliases and start date can be matched. Paste the result or choose the returned CSV file. Reloading or leaving the page discards the alias map. The project calendar and hours per imported day control the actual forecast. Check them against the brief.

## Try the sample

In the demo, create an empty project with Priya, Rahul, Aman, Neha and Harsh. Select **Preview sample** or use [Plan-IT-Sample.csv](../public/Plan-IT-Sample.csv). Check for seven tasks and six dependencies. T01 and T02 can start immediately. T05 requires both T03 and T04. The critical path is ten working days before capacity constraints or review. A member with fewer available hours may extend the forecast.

## CSV v1

Use this exact header, also available in [Plan-IT-Blank.csv](../public/Plan-IT-Blank.csv).

```csv
task_id,task_name,description,assigned_to,priority,duration_days,depends_on,category
```

| Field         | Contract                                                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| task_id       | Unique within a project including archived tasks, ignoring case. Begin with a letter or digit. Use up to 32 ASCII letters, digits, dots, underscores or hyphens. |
| task_name     | Required, up to 160 characters.                                                                                                                                  |
| description   | Up to 3,000 characters.                                                                                                                                          |
| assigned_to   | Unique full name, unique first name, prompt alias or blank. Unknown and ambiguous names require choosing a person or explicitly choosing Unassigned.             |
| priority      | Low, Medium, High or Critical.                                                                                                                                   |
| duration_days | 1 to 3,650 whole working days. A day represents six hours of effort by default. Change this in preview.                                                          |
| depends_on    | IDs in the same import, in any row order. Wrap multiple IDs in double quotes, for example `"T03,T04"`.                                                           |
| category      | Up to 120 characters.                                                                                                                                            |

Quote cells containing commas, quotes and newlines. Double any quotes inside a quoted field. CSV is limited to 1,000,000 bytes and 200 tasks at a time. Blank lines at the end are allowed. Avoid formula prefixes. Exports protect spreadsheet cells by prefixing risky values with an apostrophe.

## Confirm and recover

Expand a preview row to edit dependencies, description or category. **Fix rows** narrows the list to errors. Warnings call out duplicate titles, capacity issues and timing risks. Clear errors and check people and dates before **Confirm import**. Choosing **Cancel** discards the preview without writing anything. If a save fails, check the board before retrying.

The app parses input locally with Papa Parse. It resolves project member IDs and task references before computing dates. The same project ID and task code always produce the same import record ID. A changed project or conflicting task prevents a successful retry from duplicating an existing record. Confirmation sends the complete change set to the selected adapter. Local saves check task versions together. Live saves use a Firestore transaction with a project revision check. The project limit of 500 tasks and graph consistency are also checked by the client. The original file is discarded.

**Export CSV** includes active tasks in the selected project and the eight fields above. Round trips target a blank project with matching members. For projects exceeding the import limit, organize smaller self-contained plans before importing. CSV omits workflow history, comments, review evidence and rich task fields.
