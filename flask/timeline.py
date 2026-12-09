"""Turn the rows of the `devices` table into presence intervals.

How the logger stores data (see database.add_data): a new row is inserted only
when a host changes state; while the state stays the same, the `timestamp` of
that row is overwritten at every poll. So a row's timestamp is "the last time
this state was confirmed", and the state of row i covers roughly
[timestamp of row i-1, timestamp of row i].
For an active -> inactive change, the Freebox `last_activity` of the inactive
row gives a more precise end for the active period.
"""
from database import (cDevices_timestamp, cDevices_device_id, cDevices_primary_name, cDevices_host_type,
                      cDevices_first_activity, cDevices_last_activity, cDevices_values, cValue_active)

# the logger polls every 5 min: past this delay without update, the state is unknown
STALE_AFTER = 15 * 60


def host_segments(rows, now):
    """Return [[start, end, state], ...] for the rows of one host, ordered by id."""
    segments = []
    for row in rows:
        state = int(row[cDevices_values])
        ts = int(row[cDevices_timestamp])
        if not segments:
            first = int(row[cDevices_first_activity] or 0)
            start = first if 0 < first < ts else ts
        else:
            start = segments[-1][1]
            prev_state = segments[-1][2]
            last_activity = int(row[cDevices_last_activity] or 0)
            if prev_state == cValue_active and state != cValue_active and start < last_activity < ts:
                # the host left between two polls: last_activity is the best estimate,
                # but it cannot be much later than the last poll that saw it active
                boundary = min(last_activity, start + STALE_AFTER)
                segments[-1][1] = boundary
                start = boundary
        segments.append([start, ts, state])

    # logger still running: the last state lasts until now
    if segments and 0 <= now - segments[-1][1] <= STALE_AFTER:
        segments[-1][1] = now
    return segments


def clip(segments, from_time, to_time):
    out = []
    for start, end, state in segments:
        s, e = max(start, from_time), min(end, to_time)
        if e > s:
            out.append([s, e, state])
    return out


def build_timeline(rows_by_host, from_time, to_time, now):
    """rows_by_host: {name: [rows ordered by id]} -> list of host dicts for the API."""
    hosts = []
    for name, rows in rows_by_host.items():
        if not rows:
            continue
        last = rows[-1]
        all_segments = host_segments(rows, now)
        segments = clip(all_segments, from_time, to_time)
        online_seconds = sum(e - s for s, e, st in segments if st == cValue_active)
        online_now = int(last[cDevices_values]) == cValue_active and now - int(last[cDevices_timestamp]) <= STALE_AFTER
        last_seen = now if online_now else int(last[cDevices_last_activity] or 0)
        hosts.append({
            'name': name,
            'type': last[cDevices_host_type],
            'device_id': last[cDevices_device_id],
            'online': online_now,
            'last_seen': last_seen or None,
            'first_activity': int(last[cDevices_first_activity] or 0) or None,
            'last_update': int(last[cDevices_timestamp]),
            'online_seconds': online_seconds,
            'segments': segments,
        })
    return hosts


def group_rows(rows):
    by_host = {}
    for row in rows:
        by_host.setdefault(row[cDevices_primary_name], []).append(row)
    return by_host
