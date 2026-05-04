// ============================================================
// firebase.js — RajXShare (No Firebase Storage)
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, getDoc, updateDoc, deleteDoc, getDocs, query, where, orderBy, limit, increment, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCCJw87AV8p3ZuFpCtPrUzAdf68Wat1hEI",
  authDomain: "rajxshare.firebaseapp.com",
  databaseURL: "https://rajxshare-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "rajxshare",
  storageBucket: "rajxshare.firebasestorage.app",
  messagingSenderId: "721905875008",
  appId: "1:721905875008:web:ea3ea685fee5b1620cc7a5"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

export {
  auth, db, googleProvider,
  signInWithPopup, signOut, onAuthStateChanged,
  collection, doc, setDoc, getDoc, updateDoc, deleteDoc,
  getDocs, query, where, orderBy, limit, increment, serverTimestamp
};
