# Certificats HTTPS

Pour le développement, créez un certificat auto-signé (Git Bash contient `openssl`) :

```bash
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
  -keyout amal.key -out amal.pem -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
```

Les deux fichiers `amal.pem` et `amal.key` restent dans ce dossier et ne sont jamais commités.
En production, remplacez-les par un vrai certificat (par exemple Let's Encrypt).
