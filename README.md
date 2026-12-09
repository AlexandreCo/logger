# logger

## install pip

```
sudo apt update
sudo apt-get install python3-pip
```

## install freebox-api

```
python3 -m venv venv/
venv/bin/pip install freebox-api
```

## clone freebox-logger

```
mkdir freebox-api
cd freebox-api
git clone git@github.com:AlexandreCo/logger.git tests/
```

## crontab freebox-logger every 5min

```
crontab -e
*/5 * * * * /home/freebox/venv/bin/python /home/freebox/freebox-api/tests/flask/freebox_log_host.py
```

## install flask

```
~/venv/bin/pip install flask
```

## install matplotlib

```
~/venv/bin/pip install matplotlib
```

## Run flask server

```
$ cat server.sh
#!/bin/bash
cd /home/freebox/freebox-api/tests/flask
/home/freebox/venv/bin/flask --app '/home/freebox/freebox-api/tests/flask/webserver.py'  run --host=0.0.0.0
```

## autostart server

```
crontab -e
@reboot /home/freebox/server.sh
```

The web page is at http://<server>:5000/ :

- `/` : timeline of every device (1 h, 6 h, 24 h, 7 days, 30 days or custom dates, search, filter by type)
- `/host/<name>` : one device, time connected, last 7 days and history of connections
- `/api/timeline?from=<ts>&to=<ts>[&host=<name>]` : the same data as JSON
- `/archive` : matplotlib graphs saved by `/snapshot`

The database path can be given with `LOGGER_DB` (default: `hosts.db` in the current directory):

```
LOGGER_DB=/home/freebox/hosts.db /home/freebox/venv/bin/flask --app webserver.py run --host=0.0.0.0
```

## take snapshot everyday

```
crontab -e
0 0 * * * curl -s 127.0.0.1:5000/snapshot > /dev/null
```
