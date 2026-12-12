import os, sqlite3, secrets, time, hmac, re
from flask import Flask, request, jsonify, send_from_directory, session
from werkzeug.middleware.proxy_fix import ProxyFix
app=Flask(__name__)
app.secret_key=os.environ.get('SECRET_KEY') or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True,SESSION_COOKIE_SAMESITE='Strict',SESSION_COOKIE_SECURE=os.environ.get('HTTPS','1')=='1',MAX_CONTENT_LENGTH=8192)
DB=os.environ.get('DB_PATH',os.path.join(os.path.dirname(__file__),'history.db'))
PASSWORD=os.environ.get('ADMIN_PASSWORD','123456')
def db():
    c=sqlite3.connect(DB); c.row_factory=sqlite3.Row; return c
with db() as c:
    c.execute('CREATE TABLE IF NOT EXISTS searches(event TEXT PRIMARY KEY, visitor TEXT, platform TEXT, id TEXT, time TEXT)')
    c.execute('CREATE TABLE IF NOT EXISTS attempts(ip TEXT, time REAL)')
@app.get('/')
@app.get('/admin')
@app.get('/admin/')
def index(): return send_from_directory(os.path.dirname(__file__),'index.html')
@app.post('/api/search')
def search():
    a=request.get_json(silent=True) or {}; fields=['event','visitor','platform','id','time']
    if not isinstance(a,dict) or not all(isinstance(a.get(k),str) and 0<len(a[k])<=200 for k in fields): return '',400
    p=a['platform']; i=a['id']
    if not ((p=='google-play' and re.fullmatch(r'[A-Za-z]\w*(?:\.[A-Za-z]\w*)+',i)) or (p=='app-store' and re.fullmatch(r'\d{5,15}',i))): return '',400
    with db() as c: c.execute('INSERT OR IGNORE INTO searches VALUES(?,?,?,?,?)',[a[k] for k in fields])
    return '',204
@app.post('/api/admin/login')
def login():
    ip=request.remote_addr or ''; now=time.time()
    with db() as c:
        c.execute('DELETE FROM attempts WHERE time<?',(now-900,))
        if c.execute('SELECT count(*) FROM attempts WHERE ip=?',(ip,)).fetchone()[0]>=5:return '',429
        c.execute('INSERT INTO attempts VALUES(?,?)',(ip,now))
    a=request.get_json(silent=True) or {}; pw=a.get('password','') if isinstance(a,dict) else ''
    if not isinstance(pw,str) or not hmac.compare_digest(pw.encode(),PASSWORD.encode()):return '',401
    session.clear();session['admin']=now;return '',204
@app.get('/api/admin/history')
def history():
    if time.time()-session.get('admin',0)>3600:return '',401
    with db() as c: return jsonify([dict(r) for r in c.execute('SELECT * FROM searches ORDER BY rowid DESC LIMIT 5000')])
@app.post('/api/admin/logout')
def logout():session.clear();return '',204
if __name__=='__main__':app.run(host='127.0.0.1',port=8000)
