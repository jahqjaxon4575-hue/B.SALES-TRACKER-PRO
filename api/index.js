const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const DB_PATH = path.join(__dirname, '..', 'data.sqlite');
const JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret';

function openDb(){
  const db = new sqlite3.Database(DB_PATH);
  return db;
}

function ensureSchema(db){
  db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      password TEXT,
      displayName TEXT
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      price REAL,
      cost REAL,
      stock INTEGER,
      threshold INTEGER DEFAULT 0
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      phone TEXT
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dateISO TEXT,
      userId INTEGER,
      total REAL,
      profit REAL,
      payload TEXT
    )`);
  });
}

// seed admin if no users
function seedAdmin(db){
  db.get('SELECT COUNT(*) as c FROM users', async (err,row)=>{
    if(!err && row && row.c === 0){
      const hash = await bcrypt.hash('adminpass', 10);
      db.run('INSERT INTO users (username, password, displayName) VALUES (?, ?, ?)', ['admin', ''+hash, 'Admin']);
      console.log('Seeded admin user: admin / adminpass');
    }
  });
}

function jsonResponse(res, obj, status=200){
  res.status(status).setHeader('Content-Type','application/json').end(JSON.stringify(obj));
}

function parseAuth(req){
  const header = req.headers.authorization || '';
  const parts = header.split(' ');
  if(parts.length===2 && parts[0]==='Bearer') return parts[1];
  return null;
}

module.exports = async (req, res) => {
  try {
    const db = openDb();
    ensureSchema(db);
    seedAdmin(db);

    const url = req.url || '/';
    // route simple
    if(url.startsWith('/api/status')){
      return jsonResponse(res, {ok:true});
    }

    // register
    if(url.startsWith('/api/register') && req.method==='POST'){
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', async ()=>{
        const { username, password, displayName } = JSON.parse(body || '{}');
        if(!username||!password) return jsonResponse(res, {error:'username & password required'},400);
        const hash = await bcrypt.hash(password, 10);
        db.run('INSERT INTO users (username, password, displayName) VALUES (?, ?, ?)', [username, ''+hash, displayName||username], function(err){
          if(err) return jsonResponse(res, {error:err.message},400);
          return jsonResponse(res, {ok:true});
        });
      });
      return;
    }

    // login
    if(url.startsWith('/api/login') && req.method==='POST'){
      let body='';
      req.on('data', c=> body+=c);
      req.on('end', async ()=>{
        const { username, password } = JSON.parse(body||'{}');
        if(!username||!password) return jsonResponse(res, {error:'username & password required'},400);
        db.get('SELECT * FROM users WHERE username = ?', [username], async (err,row)=>{
          if(err || !row) return jsonResponse(res, {error:'invalid credentials'},401);
          const match = await bcrypt.compare(password, row.password);
          if(!match) return jsonResponse(res, {error:'invalid credentials'},401);
          const token = jwt.sign({ id: row.id, username: row.username, displayName: row.displayName }, JWT_SECRET, { expiresIn: '12h' });
          return jsonResponse(res, { token, user: { id: row.id, username: row.username, displayName: row.displayName } });
        });
      });
      return;
    }

    // products GET
    if(url.startsWith('/api/products') && req.method==='GET'){
      db.all('SELECT * FROM products', [], (err, rows)=>{
        if(err) return jsonResponse(res, {error:err.message},500);
        return jsonResponse(res, rows);
      });
      return;
    }

    // products POST (auth required)
    if(url.startsWith('/api/products') && req.method==='POST'){
      const token = parseAuth(req);
      if(!token) return jsonResponse(res, {error:'missing auth'},401);
      let payload;
      try{ payload = jwt.verify(token, JWT_SECRET); }catch(e){ return jsonResponse(res, {error:'invalid token'},401); }
      let body=''; req.on('data', c=> body+=c); req.on('end', ()=>{
        const { name, price, cost, stock, threshold } = JSON.parse(body||'{}');
        db.run('INSERT INTO products (name, price, cost, stock, threshold) VALUES (?, ?, ?, ?, ?)', [name, price||0, cost||0, stock||0, threshold||0], function(err){
          if(err) return jsonResponse(res, {error:err.message},500);
          return jsonResponse(res, { id: this.lastID });
        });
      });
      return;
    }

    // checkout (auth)
    if(url.startsWith('/api/checkout') && req.method==='POST'){
      const token = parseAuth(req);
      if(!token) return jsonResponse(res, {error:'missing auth'},401);
      let payload;
      try{ payload = jwt.verify(token, JWT_SECRET); }catch(e){ return jsonResponse(res, {error:'invalid token'},401); }
      let body=''; req.on('data', c=> body+=c); req.on('end', async ()=>{
        const { items, payments } = JSON.parse(body||'{}');
        if(!items || !items.length) return jsonResponse(res, {error:'no items'},400);
        try{
          let total=0, profit=0;
          for(const it of items){
            const prod = await new Promise((res2, rej2)=> db.get('SELECT * FROM products WHERE id=?', [it.productId], (err,row)=> err? rej2(err): res2(row)));
            if(!prod) return jsonResponse(res, {error:'product not found'},400);
            total += (it.price * it.qty) - (it.discount || 0);
            profit += ((it.price - (prod.cost||0)) * it.qty) - (it.discount || 0);
            await new Promise((res3, rej3)=> db.run('UPDATE products SET stock = stock - ? WHERE id = ?', [it.qty, it.productId], function(err){ if(err) rej3(err); else res3(); }));
          }
          const payloadStr = JSON.stringify({ items, payments });
          const r = await new Promise((res4, rej4)=> db.run('INSERT INTO sales (dateISO, userId, total, profit, payload) VALUES (?, ?, ?, ?, ?)', [new Date().toISOString(), payload.id, total, profit, payloadStr], function(err){ if(err) rej4(err); else res4({id: this.lastID}); }));
          const sale = await new Promise((res5, rej5)=> db.get('SELECT * FROM sales WHERE id=?', [r.id], (err,row)=> err? rej5(err): res5(row)));
          return jsonResponse(res, { sale });
        }catch(err){ return jsonResponse(res, {error:err.message},500); }
      });
      return;
    }

    // reports daily
    if(url.startsWith('/api/reports/daily') && req.method==='GET'){
      const token = parseAuth(req);
      if(!token) return jsonResponse(res, {error:'missing auth'},401);
      // accept ?date=YYYY-MM-DD
      const q = new URL('http://dummy'+url).searchParams;
      const date = q.get('date') || new Date().toISOString().slice(0,10);
      const like = date + '%';
      db.all('SELECT * FROM sales WHERE dateISO LIKE ?', [like], (err, rows)=>{
        if(err) return jsonResponse(res, {error:err.message},500);
        const totals = rows.reduce((acc,r)=>{ acc.total += r.total; acc.profit += r.profit; acc.count+=1; return acc; }, {total:0, profit:0, count:0});
        return jsonResponse(res, { rows, totals });
      });
      return;
    }

    // fallback: not found
    return jsonResponse(res, {error:'not found'},404);

  } catch (err) {
    console.error(err);
    res.status(500).end('server error');
  }
};
