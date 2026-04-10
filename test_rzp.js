const Razorpay = require("razorpay");
const rzp = new Razorpay({ key_id: "test", key_secret: "test" });
console.log("has api:", !!rzp.api);
console.log("has fundAccount:", !!rzp.fundAccount);
console.log("constructor keys:", Object.keys(rzp));
