#!/usr/bin/env bash
# ==============================================================================
# Nova Fashion E-Commerce Platform — Unified Startup System
# ==============================================================================
# Starts all platform services in one command:
#   1. Spring Boot Backend API      (Port 8080)
#   2. Python AI ChatBot Service    (Port 8001)
#   3. React / Vite Storefront      (Port 5173)
# ==============================================================================

set -e

# Base directory
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="$PROJECT_ROOT/.run"
LOG_DIR="$PROJECT_ROOT/logs"

# Ensure runtime directories exist
mkdir -p "$RUN_DIR" "$LOG_DIR"

# ANSI Colors for formatting
BOLD="\033[1m"
GREEN="\033[0;32m"
CYAN="\033[0;36m"
YELLOW="\033[1;33m"
RED="\033[0;31m"
MAGENTA="\033[0;35m"
RESET="\033[0m"

# Environment / Tool PATH resolution
export PATH="/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
for mvn_bin_dir in /Applications/apache-maven-*/bin; do
    if [ -d "$mvn_bin_dir" ]; then
        export PATH="$mvn_bin_dir:$PATH"
    fi
done
if [ -d "$HOME/.nvm/versions/node" ]; then
    LATEST_NVM_NODE="$(ls -d "$HOME/.nvm/versions/node"/v* 2>/dev/null | tail -n 1)/bin"
    if [ -d "$LATEST_NVM_NODE" ]; then
        export PATH="$LATEST_NVM_NODE:$PATH"
    fi
fi

# Load optional root .env and bridge shared AI service key from ChatBot/.env for local dev
if [ -f "$PROJECT_ROOT/.env" ]; then
    set -a
    # shellcheck disable=SC1091
    . "$PROJECT_ROOT/.env"
    set +a
fi
if [ -z "${AI_SERVICE_API_KEY:-}" ] && [ -f "$PROJECT_ROOT/ChatBot/.env" ]; then
    CHATBOT_SERVICE_KEY="$(grep -E '^AI_SERVICE_API_KEY=' "$PROJECT_ROOT/ChatBot/.env" | head -n 1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//" | tr -d '\r')"
    if [ -n "$CHATBOT_SERVICE_KEY" ]; then
        export AI_SERVICE_API_KEY="$CHATBOT_SERVICE_KEY"
    fi
fi

# Detect Python interpreter with uvicorn / fastapi support
detect_python() {
    local candidates=()
    if [ -n "$PYTHON_CMD" ] && command -v "$PYTHON_CMD" >/dev/null 2>&1; then
        candidates+=("$PYTHON_CMD")
    fi
    candidates+=(
        "$PROJECT_ROOT/ChatBot/.venv/bin/python"
        "$PROJECT_ROOT/ChatBot/venv/bin/python"
        "/opt/anaconda3/bin/python3"
        "$HOME/opt/anaconda3/bin/python3"
    )
    if command -v python3 >/dev/null 2>&1; then
        candidates+=("$(command -v python3)")
    fi
    if command -v python >/dev/null 2>&1; then
        candidates+=("$(command -v python)")
    fi

    local first_valid=""
    for py in "${candidates[@]}"; do
        if [ -x "$py" ]; then
            if [ -z "$first_valid" ]; then
                first_valid="$py"
            fi
            if "$py" -c "import uvicorn" >/dev/null 2>&1; then
                echo "$py"
                return
            fi
        fi
    done
    echo "$first_valid"
}

PYTHON_BIN="$(detect_python)"

# Helper to check if a process is still alive by PID
is_pid_running() {
    local pid="$1"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
        return 0
    else
        return 1
    fi
}

# Helper to check if a port is listening
is_port_in_use() {
    local port="$1"
    if lsof -ti :"$port" >/dev/null 2>&1; then
        return 0
    else
        return 1
    fi
}

# Get PIDs listening on a port
get_port_pids() {
    local port="$1"
    lsof -ti :"$port" 2>/dev/null || true
}

# Print the brand banner
print_banner() {
    echo -e "${BOLD}${CYAN}"
    echo "=================================================================="
    echo "         NOVA FASHION PLATFORM & AI SHOPPING ASSISTANT            "
    echo "=================================================================="
    echo -e "${RESET}"
}

# Stop all services
stop_services() {
    echo -e "${YELLOW}Stopping all platform services...${RESET}"

    # 1. Frontend (Port 5173)
    if [ -f "$RUN_DIR/frontend.pid" ]; then
        FPID=$(cat "$RUN_DIR/frontend.pid")
        if is_pid_running "$FPID"; then
            echo -e "  • Stopping React Frontend (PID: $FPID)..."
            kill "$FPID" 2>/dev/null || true
        fi
        rm -f "$RUN_DIR/frontend.pid"
    fi
    for p in $(get_port_pids 5173); do
        echo -e "  • Releasing Port 5173 (PID: $p)..."
        kill -9 "$p" 2>/dev/null || true
    done

    # 2. Python ChatBot (Port 8001)
    if [ -f "$RUN_DIR/chatbot.pid" ]; then
        CPID=$(cat "$RUN_DIR/chatbot.pid")
        if is_pid_running "$CPID"; then
            echo -e "  • Stopping AI ChatBot microservice (PID: $CPID)..."
            kill "$CPID" 2>/dev/null || true
        fi
        rm -f "$RUN_DIR/chatbot.pid"
    fi
    for p in $(get_port_pids 8001); do
        echo -e "  • Releasing Port 8001 (PID: $p)..."
        kill -9 "$p" 2>/dev/null || true
    done

    # 3. Spring Boot Backend (Port 8080)
    if [ -f "$RUN_DIR/backend.pid" ]; then
        BPID=$(cat "$RUN_DIR/backend.pid")
        if is_pid_running "$BPID"; then
            echo -e "  • Stopping Spring Boot Backend (PID: $BPID)..."
            kill "$BPID" 2>/dev/null || true
        fi
        rm -f "$RUN_DIR/backend.pid"
    fi
    for p in $(get_port_pids 8080); do
        echo -e "  • Releasing Port 8080 (PID: $p)..."
        kill -9 "$p" 2>/dev/null || true
    done

    sleep 1
    echo -e "${GREEN}✓ All services stopped successfully.${RESET}"
}

# Status checker
check_status() {
    print_banner
    echo -e "${BOLD}Current Services Status:${RESET}\n"

    # Backend
    if is_port_in_use 8080; then
        BPIDS=$(get_port_pids 8080 | tr '\n' ' ')
        HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8080/api/products 2>/dev/null || echo "000")
        echo -e "  ${GREEN}● Spring Boot Backend${RESET}    : ${BOLD}RUNNING${RESET} [Port 8080, PID(s): $BPIDS, HTTP: $HTTP_CODE]"
    else
        echo -e "  ${RED}○ Spring Boot Backend${RESET}    : ${BOLD}STOPPED${RESET} [Port 8080]"
    fi

    # ChatBot
    if is_port_in_use 8001; then
        CPIDS=$(get_port_pids 8001 | tr '\n' ' ')
        HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8001/health 2>/dev/null || echo "000")
        echo -e "  ${GREEN}● AI ChatBot Agent${RESET}       : ${BOLD}RUNNING${RESET} [Port 8001, PID(s): $CPIDS, HTTP: $HTTP_CODE]"
    else
        echo -e "  ${RED}○ AI ChatBot Agent${RESET}       : ${BOLD}STOPPED${RESET} [Port 8001]"
    fi

    # Frontend
    if is_port_in_use 5173; then
        FPIDS=$(get_port_pids 5173 | tr '\n' ' ')
        HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:5173/ 2>/dev/null || echo "000")
        echo -e "  ${GREEN}● React / Vite Storefront${RESET} : ${BOLD}RUNNING${RESET} [Port 5173, PID(s): $FPIDS, HTTP: $HTTP_CODE]"
    else
        echo -e "  ${RED}○ React / Vite Storefront${RESET} : ${BOLD}STOPPED${RESET} [Port 5173]"
    fi
    echo ""
}

# Preflight requirements check
check_prerequisites() {
    echo -e "${CYAN}Checking environment prerequisites...${RESET}"

    # Java check
    if ! command -v java >/dev/null 2>&1; then
        echo -e "${RED}Error: Java is not installed or not in PATH. Please install Java 17+!${RESET}"
        exit 1
    fi
    JAVA_VERSION=$(java -version 2>&1 | head -n 1)
    echo -e "  ✓ Java: ${GREEN}$JAVA_VERSION${RESET}"

    # Maven wrapper check
    if [ ! -f "$PROJECT_ROOT/backend/mvnw" ]; then
        echo -e "${RED}Error: backend/mvnw wrapper not found!${RESET}"
        exit 1
    fi
    chmod +x "$PROJECT_ROOT/backend/mvnw"
    if ! "$PROJECT_ROOT/backend/mvnw" --version >/dev/null 2>&1; then
        echo -e "${RED}Error: backend/mvnw could not locate a working Apache Maven installation.${RESET}"
        exit 1
    fi
    MVN_VERSION=$("$PROJECT_ROOT/backend/mvnw" --version 2>/dev/null | head -n 1 || echo "Maven")
    echo -e "  ✓ Maven: ${GREEN}$MVN_VERSION${RESET}"

    # Python check
    if [ -z "$PYTHON_BIN" ]; then
        echo -e "${RED}Error: Python 3 not found. Please install Python 3 or Anaconda!${RESET}"
        exit 1
    fi
    PY_VER=$("$PYTHON_BIN" --version 2>&1 || echo "Python 3")
    echo -e "  ✓ Python: ${GREEN}$PYTHON_BIN ($PY_VER)${RESET}"

    # Node & npm check
    if ! command -v npm >/dev/null 2>&1; then
        echo -e "${RED}Error: npm / Node.js not found in PATH!${RESET}"
        exit 1
    fi
    NODE_VER=$(node --version 2>&1 || echo "Node")
    echo -e "  ✓ Node: ${GREEN}$NODE_VER${RESET}"
}

# Launch a background service cleanly (detached session in daemon mode)
launch_bg() {
    local daemon="$1"
    local workdir="$2"
    local logfile="$3"
    local pidfile="$4"
    shift 4

    if [ "$daemon" = true ] && [ -n "$PYTHON_BIN" ]; then
        "$PYTHON_BIN" -c '
import os, subprocess, sys
workdir, logfile, pidfile = sys.argv[1:4]
cmd = sys.argv[4:]
with open(os.devnull, "rb") as devnull, open(logfile, "ab") as logf:
    p = subprocess.Popen(
        cmd,
        cwd=workdir,
        stdin=devnull,
        stdout=logf,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
with open(pidfile, "w") as pf:
    pf.write(str(p.pid) + "\n")
' "$workdir" "$logfile" "$pidfile" "$@"
    else
        (
            cd "$workdir"
            nohup "$@" </dev/null >> "$logfile" 2>&1 &
            echo $! > "$pidfile"
        )
    fi
}

# Start all platform components
start_services() {
    local daemon_mode=false
    if [ "$1" == "--daemon" ] || [ "$1" == "-d" ]; then
        daemon_mode=true
    fi

    print_banner
    check_prerequisites

    echo -e "\n${BOLD}${CYAN}Starting platform services...${RESET}"

    # 1. Start Spring Boot Backend if not already running
    local backend_started_by_us=false
    if is_port_in_use 8080; then
        echo -e "  ${YELLOW}ℹ Spring Boot Backend is already running on port 8080.${RESET}"
    else
        echo -e "  🚀 Starting Spring Boot Backend (Port 8080)..."
        launch_bg "$daemon_mode" "$PROJECT_ROOT/backend" "$LOG_DIR/backend.log" "$RUN_DIR/backend.pid" \
            "$PROJECT_ROOT/backend/mvnw" spring-boot:run
        backend_started_by_us=true
    fi

    # 2. Start Python AI ChatBot Microservice if not already running
    local chatbot_started_by_us=false
    if is_port_in_use 8001; then
        echo -e "  ${YELLOW}ℹ AI ChatBot microservice is already running on port 8001.${RESET}"
    else
        echo -e "  🤖 Starting Python AI ChatBot Agent (Port 8001)..."
        launch_bg "$daemon_mode" "$PROJECT_ROOT/ChatBot" "$LOG_DIR/chatbot.log" "$RUN_DIR/chatbot.pid" \
            "$PYTHON_BIN" -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
        chatbot_started_by_us=true
    fi

    # 3. Start React / Vite Storefront if not already running
    local frontend_started_by_us=false
    if is_port_in_use 5173; then
        echo -e "  ${YELLOW}ℹ React Storefront is already running on port 5173.${RESET}"
    else
        echo -e "  🎨 Starting React / Vite Storefront (Port 5173)..."
        launch_bg "$daemon_mode" "$PROJECT_ROOT/frontend" "$LOG_DIR/frontend.log" "$RUN_DIR/frontend.pid" \
            npm run dev
        frontend_started_by_us=true
    fi

    # Wait for service health readiness
    echo -e "\n${CYAN}Waiting for services to become healthy...${RESET}"

    local backend_ready=false
    local chatbot_ready=false
    local frontend_ready=false
    local has_crash=false

    # Probe Backend (up to 45 seconds for cold compile + startup)
    echo -n "  • Checking Backend API (http://localhost:8080)... "
    local bpid=""
    if [ -f "$RUN_DIR/backend.pid" ]; then
        bpid="$(cat "$RUN_DIR/backend.pid" 2>/dev/null || true)"
    fi
    for i in {1..45}; do
        if curl -s -f http://localhost:8080/api/health >/dev/null 2>&1 || curl -s -f http://localhost:8080/api >/dev/null 2>&1; then
            echo -e "${GREEN}✓ Ready!${RESET}"
            backend_ready=true
            break
        fi
        if [ "$backend_started_by_us" = true ] && [ -n "$bpid" ] && ! is_pid_running "$bpid" && ! is_port_in_use 8080; then
            echo -e "${RED}✗ Process exited early!${RESET}"
            echo -e "${RED}    Last lines of logs/backend.log:${RESET}"
            tail -n 15 "$LOG_DIR/backend.log" 2>/dev/null | sed 's/^/      /'
            has_crash=true
            break
        fi
        if [ "$i" -eq 45 ]; then
            echo -e "${YELLOW}Timed out waiting, still initializing in background.${RESET}"
            break
        fi
        sleep 1
    done

    # Probe ChatBot (up to 15 seconds)
    echo -n "  • Checking AI ChatBot (http://localhost:8001)... "
    local cpid=""
    if [ -f "$RUN_DIR/chatbot.pid" ]; then
        cpid="$(cat "$RUN_DIR/chatbot.pid" 2>/dev/null || true)"
    fi
    for i in {1..15}; do
        if curl -s -f http://localhost:8001/health >/dev/null 2>&1; then
            echo -e "${GREEN}✓ Ready!${RESET}"
            chatbot_ready=true
            break
        fi
        if [ "$chatbot_started_by_us" = true ] && [ -n "$cpid" ] && ! is_pid_running "$cpid" && ! is_port_in_use 8001; then
            echo -e "${RED}✗ Process exited early!${RESET}"
            echo -e "${RED}    Last lines of logs/chatbot.log:${RESET}"
            tail -n 15 "$LOG_DIR/chatbot.log" 2>/dev/null | sed 's/^/      /'
            has_crash=true
            break
        fi
        if [ "$i" -eq 15 ]; then
            echo -e "${YELLOW}Timed out waiting, still initializing in background.${RESET}"
            break
        fi
        sleep 1
    done

    # Probe Frontend (up to 15 seconds)
    echo -n "  • Checking Storefront (http://localhost:5173)... "
    local fpid=""
    if [ -f "$RUN_DIR/frontend.pid" ]; then
        fpid="$(cat "$RUN_DIR/frontend.pid" 2>/dev/null || true)"
    fi
    for i in {1..15}; do
        if curl -s -f http://localhost:5173/ >/dev/null 2>&1; then
            echo -e "${GREEN}✓ Ready!${RESET}"
            frontend_ready=true
            break
        fi
        if [ "$frontend_started_by_us" = true ] && [ -n "$fpid" ] && ! is_pid_running "$fpid" && ! is_port_in_use 5173; then
            echo -e "${RED}✗ Process exited early!${RESET}"
            echo -e "${RED}    Last lines of logs/frontend.log:${RESET}"
            tail -n 15 "$LOG_DIR/frontend.log" 2>/dev/null | sed 's/^/      /'
            has_crash=true
            break
        fi
        if [ "$i" -eq 15 ]; then
            echo -e "${YELLOW}Timed out waiting, still initializing in background.${RESET}"
            break
        fi
        sleep 1
    done

    # Service Dashboard
    if [ "$backend_ready" = true ] && [ "$chatbot_ready" = true ] && [ "$frontend_ready" = true ]; then
        echo -e "\n${BOLD}${GREEN}=================================================================="
        echo "       🚀 ALL PLATFORM SERVICES ARE LIVE AND CONNECTED!           "
        echo -e "==================================================================${RESET}"
    else
        echo -e "\n${BOLD}${YELLOW}=================================================================="
        echo "       ⚠️  PLATFORM STARTED WITH SERVICE WARNINGS / ERRORS          "
        echo -e "==================================================================${RESET}"
        echo -e "  Check logs in ${CYAN}$LOG_DIR${RESET} for any service that did not become ready."
    fi
    echo -e "  🛍️  ${BOLD}Nova Customer Storefront (UI):${RESET}   ${CYAN}http://localhost:5173${RESET}"
    echo -e "  🛡️  ${BOLD}Nova Admin Dashboard (UI):${RESET}       ${CYAN}http://localhost:5173/admin${RESET}"
    echo -e "  ⚙️  ${BOLD}Nova Spring Boot REST API:${RESET}       ${CYAN}http://localhost:8080/api${RESET}"
    echo -e "  🤖 ${BOLD}Nova AI ChatBot Service:${RESET}         ${CYAN}http://localhost:8001/docs${RESET}"
    echo -e "  📁 ${BOLD}Logs Directory:${RESET}          ${CYAN}$LOG_DIR${RESET}"
    echo -e "------------------------------------------------------------------"
    echo -e "  • Stop all services:         ${BOLD}./start.sh stop${RESET} or ${BOLD}./stop.sh${RESET}"
    echo -e "  • Check health status:       ${BOLD}./start.sh status${RESET}"
    echo -e "  • Tail logs:                 ${BOLD}./start.sh logs [backend|chatbot|frontend]${RESET}"
    echo -e "==================================================================\n"

    if [ "$has_crash" = true ]; then
        echo -e "${RED}One or more services exited during startup. Fix the error above and re-run ./start.sh.${RESET}\n"
        exit 1
    fi

    if [ "$daemon_mode" = false ]; then
        echo -e "${YELLOW}Running in foreground. Press [Ctrl+C] to cleanly stop all services.${RESET}\n"
        trap stop_services INT TERM
        # Keep foreground alive while monitoring
        while true; do
            sleep 2
        done
    fi
}

# Tail logs helper
tail_logs() {
    local target="$1"
    case "$target" in
        backend)
            tail -f "$LOG_DIR/backend.log"
            ;;
        chatbot)
            tail -f "$LOG_DIR/chatbot.log"
            ;;
        frontend)
            tail -f "$LOG_DIR/frontend.log"
            ;;
        *)
            echo -e "${CYAN}Tailing all service logs (Ctrl+C to exit)...${RESET}"
            tail -f "$LOG_DIR/backend.log" "$LOG_DIR/chatbot.log" "$LOG_DIR/frontend.log"
            ;;
    esac
}

# Entrypoint argument parsing
case "$1" in
    stop)
        stop_services
        ;;
    status)
        check_status
        ;;
    restart)
        stop_services
        sleep 2
        start_services "$2"
        ;;
    logs)
        tail_logs "$2"
        ;;
    --help|-h)
        print_banner
        echo "Usage: ./start.sh [COMMAND|OPTION]"
        echo ""
        echo "Commands:"
        echo "  (none)      Start all services in foreground (Ctrl+C to stop)"
        echo "  --daemon|-d Start all services as background daemons"
        echo "  stop        Stop all running services"
        echo "  restart     Restart all services"
        echo "  status      Check health and port status of all services"
        echo "  logs [svc]  Tail service logs (backend | chatbot | frontend | all)"
        echo ""
        ;;
    *)
        start_services "$1"
        ;;
esac
