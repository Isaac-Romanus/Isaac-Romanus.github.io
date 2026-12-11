export default function AboutPage() {
  return (
    <>
      <section className="field-header">
        <div className="wrap">
          <h1>About this notebook</h1>
          <p className="field-desc">What this is, how it is organized, and what the signed-in site stores.</p>
        </div>
      </section>
      <section className="section wrap prose">
        <p>
          This is a personal study notebook for anatomic and surgical pathology, kept intentionally simple, calm, and fast.
        </p>
        <h2>How it is organized</h2>
        <ul>
          <li>Fields list entries for each subspecialty, with optional tag filters.</li>
          <li>Entries are Markdown notes with quick facts, galleries, and related questions.</li>
          <li>Tags use a controlled vocabulary.</li>
          <li>The question bank saves practice progress to the signed-in account.</li>
        </ul>
        <h2>Login and stored data</h2>
        <p>
          Access uses a real server login. Registration is closed. The server stores a username, a password hash, session hashes, a recovery-code hash, and study progress.
          Progress is kept with the application database in Stockholm when the site is hosted there.
        </p>
        <p>
          You can export progress from the account page, and you can delete progress while keeping the account. There is no analytics in this release.
        </p>
        <h2>Further reading</h2>
        <p>
          After an incorrect practice answer, the reading panel shows the stored question explanation and links to PathologyOutlines.
          Linked material belongs to PathologyOutlines.com and is not reproduced on this site. Courtesy of PathologyOutlines.com.
        </p>
      </section>
    </>
  );
}
