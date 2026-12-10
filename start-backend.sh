#!/bin/bash
# Starts the Spring Boot backend on JDK 21 using the real database in ./data
cd "$(dirname "$0")" || exit 1

# A second copy would fail on the locked H2 database, so stop early with a clear message.
PID=$(lsof -tiTCP:8080 -sTCP:LISTEN 2>/dev/null | head -1)
if [ -n "$PID" ]; then
  echo "Backend is already running on port 8080 (PID $PID). Nothing to start."
  echo "To restart it: kill $PID   and then run ./start-backend.sh again."
  exit 0
fi
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
"ecommerce 2/mvnw" -f "ecommerce 2/pom.xml" spring-boot:run "-Dspring-boot.run.arguments=--spring.datasource.url=jdbc:h2:file:$PWD/data/ecommerce_db" 2>&1 |
  awk '{ print; fflush() }
       /Started EcommerceApplication/ {
         print ""
         print "=============================================="
         print "  BACKEND READY  ->  http://localhost:8080"
         print "  (Ctrl+C to stop)"
         print "=============================================="
         print ""
         fflush()
       }'
