const express = require("express");
const fetch = require("node-fetch"); // make sure npm install node-fetch@2

module.exports = (db, sms_api_key) => {
  const router = express.Router();

  // POST /jobs/post
  router.post("/post", async (req,res) => {
    const { jobId, title, skill, area } = req.body;

    try {
      // Save job
      await db.collection("jobs").doc(jobId).set({
        title, skill, area, createdAt: new Date()
      });

      // Find workers
      const snapshot = await db.collection("users")
        .where("area","==",area)
        .get();

      let workers = [];
      snapshot.forEach(doc => {
        const user = doc.data();
        if(user.skills && user.skills.includes(skill)){
          workers.push(user);
        }
      });

      // Send SMS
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
          const data = await response.text();
          console.log("✅ SMS Sent:", data);
        } catch(error){
          console.error("❌ Error sending SMS:", error.message);
        }
      }

      res.send({status:"success", notified: workers.length});

    } catch(error){
      console.error(error);
      res.status(500).send({status:"error", error:error.message});
    }
  });

  // GET /jobs/:jobId/workers
  router.get("/:jobId/workers", async (req,res) => {
    const { jobId } = req.params;

    try {
      const snapshot = await db.collection("job_interests")
        .where("jobId","==",jobId)
        .get();

      const results = [];
      snapshot.forEach(doc => results.push(doc.data()));

      res.send(results);

    } catch(error){
      console.error(error);
      res.status(500).send({status:"error", error:error.message});
    }
  });

  return router;
};