export const liveGames = [
  {id:'food_wheel',name:'ফুড হুইল',icon:'🍽️',color:'#d4a017'},
  {id:'greedy_lion',name:'Greedy Lion',icon:'🦁',color:'#F5A31B'},
  {id:'lion_wheel',name:'সিংহ ফুড হুইল',icon:'🎡',color:'#c98a2b'},
  {id:'night_wheel',name:'নাইট ফুড হুইল',icon:'🌙',color:'#8a5a12'},
  {id:'jackpot_fruit',name:'জ্যাকপট ফ্রুট',icon:'🍒',color:'#e8b64c'},
  {id:'slots',name:'স্লটস',icon:'🎰',color:'#a67c2e'},
  {id:'carrom',name:'ক্যারাম বোর্ড',icon:'🔴',color:'#d4a017'},
  {id:'chess_3d',name:'দাবা ৩ডি',icon:'♟️',color:'#f5c542'},
];
export const roomThemeDetails = [
  { id: 2, name: 'রয়্যাল গোল্ডেন', bg: 'linear-gradient(180deg,#432b04,#9b6818 35%,#261502 70%,#110901)', color: '#FFD700' },
  { id: 0, name: 'সাইবার নিয়ন', bg: 'linear-gradient(180deg,#5B3FA8,#FF8A5B 30%,#3A2A7A 48%,#0E8C94 66%,#1A1040)', color: '#FF8A5B' },
  { id: 1, name: 'ওশান অ্যাকোয়া', bg: 'linear-gradient(180deg,#134e5e,#24b47e 50%,#09203f)', color: '#24b47e' },
  { id: 3, name: 'সানসেট পিঙ্ক', bg: 'linear-gradient(180deg,#F28BFF,#7A2BE0 55%,#1A1040)', color: '#F28BFF' },
  { id: 4, name: 'এমেরাল্ড অরোরা', bg: 'linear-gradient(180deg,#093028,#237a57 50%,#0c1b17)', color: '#2ecc71' },
  { id: 5, name: 'মিডনাইট গ্যালাক্সি', bg: 'linear-gradient(180deg,#1c1038,#321c60 45%,#0b0417)', color: '#9b59b6' },
  { id: 6, name: 'রুবি ফ্লেম', bg: 'linear-gradient(180deg,#4a000e,#990024 45%,#1e0007)', color: '#e74c3c' },
  { id: 7, name: 'ডার্ক অবসিডিয়ান', bg: 'linear-gradient(180deg,#2c3e50,#1a252f 50%,#0d1317)', color: '#95a5a6' },
];
export const roomThemes = roomThemeDetails.map(t => t.bg);

export const defaultRoomThemeId = 2; // Royal Golden — default room theme
