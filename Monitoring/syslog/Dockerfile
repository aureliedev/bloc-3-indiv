# Serveur syslog (rsyslog). L'image officielle n'existe pas pour processeur ARM.
FROM alpine:3.24
# Applique les correctifs d'Alpine (moins de vulnérabilités)
RUN apk upgrade --no-cache && apk add --no-cache rsyslog \
  && mkdir -p /var/log/epouvante && chown 1000:1000 /var/log/epouvante
COPY rsyslog.conf /etc/rsyslog.conf
USER 1000:1000
EXPOSE 1514
CMD ["rsyslogd", "-n", "-f", "/etc/rsyslog.conf", "-i", "/tmp/rsyslogd.pid"]
