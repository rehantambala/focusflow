// Who runs FocusFlow, and where it is kept. The public pages read these values and write none of their own.
// A region that is not chosen yet is left blank. The pages then say nothing about it, and a production build is refused (tests/owner.test.js).
export const OWNER = { name: "Rehan", email: "24071a1258@vnrvjiet.in" };
export const HOSTS = {
  server: { company: "Amazon Web Services", region: "" },   // one virtual machine: the app, and the search index of the notes
  files: { company: "Amazon S3", region: "" },   // the uploaded files
  database: { company: "MongoDB Atlas", region: "" },   // everything else that is kept
};
// What has still to be filled in, by name.
export const blanks = (owner = OWNER, hosts = HOSTS) => [...Object.entries(owner).filter(([, v]) => !v?.trim()).map(([k]) => `owner ${k}`),
  ...Object.entries(hosts).flatMap(([k, h]) => ["company", "region"].filter(x => !h[x]?.trim()).map(x => `${k} ${x}`))];
