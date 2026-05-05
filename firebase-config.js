// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBLFNQhWUOp1ZQYcpvd7qzICRFZgP_iBbQ",
  authDomain: "gully-cricket-8d403.firebaseapp.com",
  projectId: "gully-cricket-8d403",
  storageBucket: "gully-cricket-8d403.firebasestorage.app",
  messagingSenderId: "815980641718",
  appId: "1:815980641718:web:19b8c93efc3f3f846e5517",
  measurementId: "G-LH64XJLKJ9"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);