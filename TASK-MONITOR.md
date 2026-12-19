# G8Code Task Monitor V2 · Class Record only

Open **Admin V2 → Academics → Task Monitor**. The same page is available from Overview and Quick find.

## Installation

- If the first Task Monitor patch is already installed, replace `admin-v2.html`, `admin-task-monitor.js` and `admin-task-monitor.css` together. No backend changes are needed for this revision.
- If installing for the first time on the original app, also replace `script.js`. The supplied Firestore rules allow teachers to list protected taskScores. Check that the same rules are published. Preserve any more recent rules in your deployment.
- Reload Admin V2. Publish Google Sheets updates through **Compliance & Grades**. The full package includes the supplied backend files unchanged.

## Included records

The monitor uses only published Class Record documents in `subjectCompliance` and their matching `taskScores` groups. Student names, IDs, sections, term, task lists and totals all come from these records. Students appearing only in the account directory are excluded. The latest published copy per student, subject and term is used. Only currently available terms are shown.

Written works, performance tasks and term assessments are included. A quiz recorded as a written work appears under that class record entry. Standalone quizzes, projects, rubrics, activities and submissions have no effect on this screen, even when IDs match. The other admin tools are unchanged.

## Reading the dashboard

Choose a section, term and task. Open **Compare tasks** to see totals for all tasks in the selection. Click a total to filter the student table, then click it again to clear that filter. Search, sorting and pagination leave the group totals unchanged.

Completed includes students with scores and those awaiting scores. Zero counts as a score. A blank score with a completion marker is awaiting a score. Without any evidence of completion in the Class Record, a blank is classified as not submitted. A missing maximum leaves the percentage and pass/fail classification unavailable. The passing threshold is 75% before rounding.

Firestore listeners refresh the screen after publication. They stop when the teacher leaves the monitor or signs out. Score documents from a different publication are ignored.
