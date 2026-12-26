# One image for the whole live service. It runs a game server, or the directory with the command `node server/directory.mjs`.
# See server/README.md and compose.yml.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8787 DATA=/data LAN=0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir /data && chown node /data
COPY index.html style.css sw.js manifest.webmanifest ./
COPY icons ./icons
COPY fonts ./fonts
COPY src ./src
COPY server ./server
USER node
VOLUME /data
EXPOSE 8787
HEALTHCHECK CMD node -e "const at='http://localhost:'+process.env.PORT;Promise.any(['/status','/dir'].map(p=>fetch(at+p).then(r=>{if(!r.ok)throw 0}))).then(()=>process.exit(0),()=>process.exit(1))"
CMD ["node", "server/main.mjs"]
