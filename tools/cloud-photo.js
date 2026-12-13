// Look at a check-in photo from the cloud copy, for Claude's weekly analysis.
//   node tools/cloud-photo.js key <keyfile>            make a reader key; prints only its SHA-256 (hex)
//   node tools/cloud-photo.js get <keyfile> <id> <out>  download photo <id> to <out>
// Register the printed hash in SQL, valid for a few minutes:
//   insert into bb.keys (hash, kind, expires_at) values (decode('<hex>', 'hex'), 'reader', now() + interval '15 minutes');
// Keep the key file outside the repo, and delete it afterwards.
const fs = require("fs"), crypto = require("crypto");
const URL_ = "https://fcjjwhcktynhqkctelsb.supabase.co", KEY = "sb_publishable_7auFvn8IneveNAiqazfIsQ_V05pEPsW";
const [cmd, keyFile, id, out] = process.argv.slice(2);
(async () => {
  if (cmd === "key") {
    const k = "bbr_" + crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(keyFile, k, { mode: 0o600 });
    console.log(crypto.createHash("sha256").update(k, "utf8").digest("hex"));
  } else if (cmd === "get") {
    const k = fs.readFileSync(keyFile, "utf8").trim();
    const r = await fetch(`${URL_}/rest/v1/rpc/bb_photo_get`, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_key: k, p_id: id }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.message || r.status);
    if (!j) throw new Error("no photo with id " + id);
    fs.writeFileSync(out, Buffer.from(j.data, "base64"));
    console.log(`saved ${out} (${j.mime})`);
  } else {
    console.log("usage: key <keyfile> | get <keyfile> <id> <out>");
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
