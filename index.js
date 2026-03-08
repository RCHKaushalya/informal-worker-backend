const express = require("express");
const admin = require("firebase-admin");
const bodyParser = require("body-parser");
const cors = require("cors");

const sms_api_key = "121a66e53543e2230b8075688522be30180d477c";

const app = express();

app.use(cors());
app.use(bodyParser.urlencoded({ extended: true })); // SMS gateway posts as form-data
app.use(bodyParser.json());

const serviceAccount = require("./firebase.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

app.get("/", (req,res)=>{
  res.send("Backend running");
});

app.listen(3000, ()=>{
  console.log("Server running on port 3000");
});

app.get("/test-users", async (req,res)=>{

  const snapshot = await db.collection("users").get();

  let users = [];

  snapshot.forEach(doc=>{
    users.push(doc.data());
  });

  res.send(users);

});

app.post("/job-posted", async (req,res)=>{

  const { jobId, skill, area, title } = req.body;

  try {

    const usersSnapshot = await db
      .collection("users")
      .where("area","==",area)
      .get();

    let workers = [];

    usersSnapshot.forEach(doc=>{
      const user = doc.data();

      if(user.skills && user.skills.includes(skill)){
        workers.push(user);
      }
    });

    for(const worker of workers){
      const message =
`නව වැඩක් ඇත
Job ID: ${jobId}

උනන්දුවක් තිබේ නම්:
${jobId} 1

අකමැති නම්:
${jobId} 0`;


      const url = `https://app.sms-gateway.app/services/send.php?key=${sms_api_key}&number=${encodeURIComponent(worker.phone)}&message=${encodeURIComponent(message)}&devices=10959|1&type=sms&useRandomDevice=1&prioritize=0`;
        
        try {
          const response = await fetch(url);
          const data = await response.text(); // or .json() if API returns JSON
          console.log("✅ SMS Sent:", data);
        } catch (error) {
          console.error("❌ Error sending SMS:", error.message);
        }
    }

    res.send({status:"sms sent", workers:workers.length});

  } catch(error){

    console.log(error);
    res.status(500).send("Error sending SMS");

  }

});

app.post("/sms-reply", async (req, res) => {
  try {
    const signature = req.headers["x-sg-signature"];
    if (!signature) {
      return res.status(400).send("Signature not found");
    }

    const messagesRaw = req.body.messages; // should be a JSON string
    if (!messagesRaw) {
      return res.status(400).send("Messages not found");
    }

    // Compute HMAC SHA256
    const hash = crypto
      .createHmac("sha256", API_KEY)
      .update(messagesRaw)
      .digest("base64");

    if (hash !== signature) {
      return res.status(401).send("Signature mismatch");
    }

    const messages = JSON.parse(messagesRaw);

    for (const message of messages) {
      const { number, message: text } = message;

      // Example: parse "JOBID 1" or "JOBID 0"
      const parts = text.trim().split(" ");
      if (parts.length === 2) {
        const [jobId, responseFlag] = parts;
        const interested = responseFlag === "1";

        // Find user by phone number
        const userSnapshot = await db.collection("users")
          .where("phone", "==", number)
          .limit(1)
          .get();

        if (!userSnapshot.empty) {
          const userDoc = userSnapshot.docs[0];
          await db.collection("job_interests").add({
            jobId,
            userId: userDoc.id,
            interested,
            timestamp: new Date()
          });
        }
      }

      // Example: reply to "hi"
      if (text.toLowerCase() === "hi") {
        console.log("User said hi — you could send a reply here.");
      }
    }

    res.send({ status: "success" });
  } catch (err) {
    console.error(err);
    res.status(500).send("Error processing reply");
  }
});

app.get("/job/:jobId/workers", async (req,res) => {
  const { jobId } = req.params;

  const snapshot = await db.collection("job_interests")
    .where("jobId","==",jobId)
    .get();

  const results = [];
  snapshot.forEach(doc => results.push(doc.data()));

  res.send(results);
});