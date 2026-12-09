# Serveur syslog (rsyslog). L'image officielle n'existe pas pour processeur ARM.
FROM alpine:3.24
# Applique les correctifs d'Alpine (moins de vulnérabilités)
# rsyslogd est déplacé : sur un hôte Ubuntu, le profil AppArmor de /usr/sbin/rsyslogd
# s'appliquait aussi à ce conteneur et lui interdisait d'écrire dans /tmp.
RUN apk upgrade --no-cache && apk add --no-cache rsyslog \
  && mkdir -p /usr/local/sbin && mv /usr/sbin/rsyslogd /usr/local/sbin/rsyslogd \
  && mkdir -p /var/log/epouvante && chown 1000:1000 /var/log/epouvante
COPY rsyslog.conf /etc/rsyslog.conf
USER 1000:1000
EXPOSE 1514
CMD ["/usr/local/sbin/rsyslogd", "-n", "-f", "/etc/rsyslog.conf", "-i", "/tmp/rsyslogd.pid"]
