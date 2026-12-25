# The Moldwarp server: it serves the game and runs the shared realms. See server/README.md.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8787 DATA=/data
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
HEALTHCHECK CMD node -e "fetch('http://localhost:'+process.env.PORT+'/status').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/main.mjs"]
