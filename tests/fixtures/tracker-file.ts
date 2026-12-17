// A small file in the Daily Tracker's data.js shape, for tests.
export const FILE = `// Tracker data. The daily update adds a day.
window.TRACKER = {
  "person": {"name":"Deepak Kumar"},
  "updated": "2026-12-18 00:04",
  "projects": [
    {"id":"growth","name":"Growth Desk","about":"x","status":"Live"},
    {"id":"it","name":"IT setup","about":"y","status":"In progress"}
  ],
  "next": [
    {"p":"growth","t":"Client emails: the rest of the list","s":"progress"},
    {"p":"nope","t":"Something waiting on someone","s":"waiting"}
  ],
  "days": [
    {"date":"2026-11-05","items":[{"p":"it","t":"Set up Claude on the work PC","s":"done"},{"p":"growth","t":"${'Long line '.repeat(30)}","s":"done"}]},
    {"date":"2026-12-17","items":[{"p":"growth","t":"  Website review\\nwith Arun ","s":"progress"}]},
    {"date":"2026-12-25","items":[{"p":"it","t":"A future day","s":"done"}]}
  ]
};
`;
