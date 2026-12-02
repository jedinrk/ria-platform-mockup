FROM eclipse-temurin:25-jre-noble

COPY . /srv/app
RUN rm -rf /srv/app/.git /srv/app/.context /srv/app/.conductor /srv/app/tests /srv/app/docs /srv/app/Dockerfile

EXPOSE 8080
CMD ["jwebserver", "-b", "0.0.0.0", "-p", "8080", "-d", "/srv/app"]
