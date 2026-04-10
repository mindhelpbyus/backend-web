import Razorpay from "razorpay";
const rzp = new Razorpay({ key_id: "test", key_secret: "test" });
console.log("has api:", !!(rzp as any).api);
console.log("has fundAccount:", !!(rzp as any).fundAccount);
