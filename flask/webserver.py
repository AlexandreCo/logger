import os
import shutil
import time

from flask import Flask, render_template, request, jsonify, redirect, url_for, abort

from database import Database
from timeline import build_timeline, group_rows, host_segments

app = Flask(__name__)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
# path of the sqlite file written by freebox_log_host.py
DB_PATH = os.environ.get('LOGGER_DB', 'hosts.db')
ARCHIVE_DIR = os.path.join(BASE_DIR, 'static', 'archive')

DAY = 24 * 60 * 60


def time_range():
    """Read ?from=&to= (unix timestamps), default: last 24 hours."""
    now = int(time.time())
    try:
        to_time = int(request.args.get('to', now))
        from_time = int(request.args.get('from', to_time - DAY))
    except ValueError:
        abort(400, 'from and to must be unix timestamps')
    if from_time >= to_time:
        abort(400, 'from must be before to')
    return from_time, to_time, now


@app.route('/', methods=['GET'])
def home():
    return render_template('index.html')


@app.route('/host/<path:name>', methods=['GET'])
def host(name):
    db = Database(DB_PATH)
    rows = db.get_host_data(name)
    db.close()
    if not rows:
        abort(404)
    now = int(time.time())
    segments = host_segments(rows, now)
    changes = [{'start': s, 'end': e, 'state': st} for s, e, st in reversed(segments)]
    last = rows[-1]
    info = {
        'name': name,
        'device_id': last[2],
        'type': last[4],
        'first_activity': last[5],
        'last_activity': last[6],
        'last_time_reachable': last[7],
    }
    return render_template('host.html', info=info, changes=changes)


@app.route('/data', methods=['GET'])
def data():
    # old url, kept for bookmarks
    name = request.args.get('host')
    if not name:
        return redirect(url_for('home'))
    return redirect(url_for('host', name=name))


@app.route('/api/timeline', methods=['GET'])
def api_timeline():
    from_time, to_time, now = time_range()
    name = request.args.get('host')
    db = Database(DB_PATH)
    rows = db.get_host_data(name) if name else db.get_all_data()
    db.close()
    hosts = build_timeline(group_rows(rows), from_time, to_time, now)
    return jsonify({'from': from_time, 'to': to_time, 'now': now, 'hosts': hosts})


@app.route('/snapshot', methods=['GET'])
def snapshot():
    """Save the matplotlib graph into static/archive (called by the daily cron)."""
    from_time, to_time, _ = time_range()
    import export  # matplotlib is slow to import, load it only here
    cwd = os.getcwd()
    db_path = os.path.abspath(DB_PATH)
    os.chdir(BASE_DIR)  # export.py writes into static/ relatively
    try:
        export.get_jpg_file(db_path, from_time, to_time)
    finally:
        os.chdir(cwd)
        export.plt.close('all')  # get_jpg_file opens a new figure at each call
    shutil.copyfile(os.path.join(BASE_DIR, 'static', 'images', 'lastday.png'),
                    os.path.join(ARCHIVE_DIR, '%d_%d.png' % (from_time, to_time)))
    return redirect(url_for('static', filename='archive/%d_%d.png' % (from_time, to_time)))


@app.route('/archive', methods=['GET'])
def archive():
    files = []
    for f in os.listdir(ARCHIVE_DIR):
        if not f.endswith('.png'):
            continue
        try:
            start, end = (int(x) for x in f[:-4].split('_'))
        except ValueError:
            continue
        files.append({'file': f, 'from': start, 'to': end})
    files.sort(key=lambda x: x['to'], reverse=True)
    return render_template('archive.html', files=files)
