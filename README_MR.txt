MY LIFE 365 — Setup

या फोल्डरमधील सर्व फाइल्स एकाच ठिकाणी ठेवा:
index.html, style.css, app.js, sw.js, manifest.webmanifest

महत्त्वाचे: फक्त index.html फोनवर उघडल्याने Firebase login काही वेळा file:// मुळे चालत नाही. पूर्ण app चालवण्यासाठी या फाइल्स web hosting वर deploy करा (उदा. Netlify Drop) आणि HTTPS URL उघडा.

Firebase Email/Password Authentication आणि Firestore rules आधी configure केलेले असणे आवश्यक आहे. APK ही ZIP नाही; Android APK बनवण्यासाठी स्वतंत्र packaging/build प्रक्रिया लागते.
