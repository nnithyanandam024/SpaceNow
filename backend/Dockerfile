FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
RUN apt-get update -qq && apt-get install -y -qq ca-certificates ca-certificates-java >/dev/null
COPY pom.xml .
RUN mvn dependency:go-offline -B
COPY src ./src
RUN mvn clean package -DskipTests -B

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
