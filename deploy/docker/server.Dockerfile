FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build/agentpath-server
COPY agentpath-server/pom.xml ./pom.xml
COPY agentpath-server/.mvn/central-settings.xml .mvn/central-settings.xml
COPY agentpath-server/src src
COPY resources/starter /build/resources/starter
RUN --mount=type=cache,target=/root/.m2/repository \
    mvn -B -ntp -s .mvn/central-settings.xml -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /build/agentpath-server/target/open-agent-lab-*.jar /app/app.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
