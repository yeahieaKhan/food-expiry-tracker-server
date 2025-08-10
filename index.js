const express = require("express");
require("dotenv").config(); // Load .env variables
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const app = express();
const port = 3000;
const cookieParser = require("cookie-parser");

//middleware

app.use(express.json());
app.use(
  cors({
    origin: ["http://localhost:5173"],
    credentials: true,
  })
);
app.use(cookieParser());

const logger = (req, res, next) => {
  console.log("Inside the logger middleware");
  next();
};

const verifyToken = (req, res, next) => {
  const token = req?.cookies?.token;
  console.log("Cookie in middleware", token);

  if (!token) {
    return res.status(401).send({ message: "unauthorized access" });
  }

  jwt.verify(token, process.env.JWT_SECRET, (error, decoded) => {
    if (error) {
      return res.status(401).send({ message: "unauthorized access" });
    }
    console.log(decoded);
    req.decoded = decoded;
    next();
  });
};

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const uri = process.env.MONGODB_URI;
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // await client.connect();
    // Send a ping to confirm a successful connection
    const database = client.db("food_expiry_db");
    const foodStored = database.collection("food_stored");

    //  jwt related api

    app.post("/jwt", async (req, res) => {
      const userData = req.body;

      const token = jwt.sign(userData, process.env.JWT_SECRET, {
        expiresIn: "1d",
      });

      res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
      });
      res.send({ success: true });
    });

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

    app.get("/my-item", verifyToken, async (req, res) => {
      // console.log("insite my term ", req.cookies);
      const userEmail = req.query.email;

      if (userEmail == !req.decoded.email) {
        return res.status(403).send({ message: "forbidder access" });
      }

      const query = { userEmail };
      const result = await foodStored.find(query).toArray();
      res.send(result);
    });

    app.get("/upcoming-expiry-foods", async (req, res) => {
      const toDayDate = new Date().toISOString().split("T")[0];

      const expireNear = new Date();
      expireNear.setDate(expireNear.getDate() + 5);
      const expireWithInFiveDays = expireNear.toISOString().split("T")[0];

      try {
        const foods = await foodStored
          .find({
            expiryDate: {
              $gte: toDayDate,
              $lte: expireWithInFiveDays,
            },
          })
          .sort({ expiryDate: 1 })
          .limit(6)
          .toArray();

        res.send(foods);
      } catch (error) {
        res.status(500).send({ message: "Internal server error" });
      }
    });

    app.get("/expire-food", async (req, res) => {
      const todayDate = new Date().toISOString().split("T")[0];
      try {
        const expiryFood = await foodStored
          .find({ expiryDate: { $lt: todayDate } })
          .sort({ expiryDate: 1 })
          .toArray();
        res.send(expiryFood);
      } catch (error) {
        res.status(500).send({ message: "Internal server error" });
      }
    });

    // search food

    app.get("/search-stored-food", async (req, res) => {
      const key = req.query.key;
      try {
        const query = {
          $or: [
            { foodtitle: { $regex: key, $options: "i" } },
            { category: { $regex: key, $options: "i" } },
            { quantity: { $regex: key, $options: "i" } },
          ],
        };
        const result = await foodStored.find(query).toArray();
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Internal server error" });
      }
    });

    app.get("/foodDetails/:id/comments", async (req, res) => {
      const id = req.params.id;

      try {
        const result = await foodStored
          .aggregate([
            { $match: { _id: new ObjectId(id) } },
            {
              $project: {
                comment: {
                  $sortArray: {
                    input: "$comment",
                    sortBy: { commentedAt: -1 },
                  },
                },
              },
            },
          ])
          .toArray();

        if (!result.length) {
          return res.status(404).send({ message: "Food item not found" });
        }

        res.send(result[0].comment);
      } catch (error) {
        console.error("Error retrieving comments:", error);
        res.status(500).send({ message: "Internal server error" });
      }
    });

    // post group data
    app.post("/add-food", logger, verifyToken, async (req, res) => {
      console.log("cookie in food", req.cookies);

      const addFood = req.body;
      const foodDate = req.body;
      const now = new Date();
      const foodAddedDate = now.toISOString().split("T")[0];
      // food added date

      addFood.foodAddedDate = foodAddedDate;
      const result = await foodStored.insertOne(addFood, foodDate);
      res.send(result);
    });

    //comments

    app.post("/foodDetails/:id/comment", async (req, res) => {
      const id = req.params.id;
      const commentText = req.body.comment;

      try {
        const query = { _id: new ObjectId(id) };
        const update = {
          $push: {
            comment: {
              text: commentText,
              commentedAt: new Date().toISOString(),
            },
          },
        };

        const result = await foodStored.updateOne(query, update);
        res.send(result);
      } catch (error) {
        console.error("Error adding comment:", error);
        res.status(500).send({ message: "Internal server error" });
      }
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

    // await client.db("admin").command({ ping: 1 });
    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
  } finally {
    // Ensures that the client will close when you finish/error
  }
}
run().catch(console.dir);

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
