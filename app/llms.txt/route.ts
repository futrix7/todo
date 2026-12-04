export async function GET() {
  const text = `# Workito

Workito is a productivity app for planning works, building habits, and tracking daily progress.

## Key pages
- /: Overview of the Workito work and habit planner
- /login: Sign in to an existing Workito workspace
- /register: Create a Workito account
- /works: View and manage daily works
- /habits: Track recurring habits and streaks
- /calendar: Review scheduled work and routines

## Brand summary
Workito helps individuals organize priorities, turn routines into habits, and reflect on daily progress in one calm workspace.
`;

  return new Response(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
