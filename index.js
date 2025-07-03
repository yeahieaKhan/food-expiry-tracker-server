const express = require("express");
require("dotenv").config(); // Load .env variables
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const cors = require("cors");
const app = express();
const port = process.env.PORT || 3000;

//middleware

app.use(express.json());
app.use(cors());

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const uri =
  "mongodb+srv://food-expiry-tracker:Gm7eZamdQYifmDg0@cluster0.3b745ya.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0";
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    await client.connect();
    // Send a ping to confirm a successful connection
    const database = client.db("food_expiry_db");
    const foodStored = database.collection("food_stored");
    // get all food data
    app.get("/all-food", async (req, res) => {
      try {
        const query = await foodStored.find().toArray();
        res.send(query);
      } catch (error) {
        res.status(500).send({ message: "Internal server error" });
      }
    });

    //food details

    app.get("/foodDetails/:id", async (req, res) => {
      const id = req.params.id;
      console.log("Requested food ID:", id);

      try {
        const query = { _id: new ObjectId(id) };
        const result = await foodStored.findOne(query);
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Internal server Error" });
      }
    });

    // my added food item

    app.get("/my-item", async (req, res) => {
      const userEmail = req.query.email;
      const query = { userEmail };
      const result = await foodStored.find(query).toArray();
      res.send(result);
    });

    // post group data
    app.post("/add-food", async (req, res) => {
      const addFood = req.body;
      const result = await foodStored.insertOne(addFood);
      res.send(result);
    });

    // updated items
    // update
    app.put("/updated-item/:id", async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };
      const options = { upsert: true };
      const updatedItem = req.body;
      const updatedDoc = {
        $set: updatedItem,
      };
      const result = await foodStored.updateOne(filter, updatedDoc, options);
      res.send(result);
    });

    //delete item

    app.delete("/item-delete/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await foodStored.deleteOne(query);
      res.send(result);
    });

    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
  }
}
run().catch(console.dir);

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
