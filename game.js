
const canvas = document.getElementById("pantalla");
const ctx = canvas.getContext("2d");

// ==========================================
// CONFIGURACIÓN GENERAL
// ==========================================

const ANCHO = 1280;
const ALTO = 720;
const PISO = 620;

const FPS_BASE = 60;
const MILISEGUNDOS_FRAME = 1000 / FPS_BASE;

canvas.width = ANCHO;
canvas.height = ALTO;

// ==========================================
// RÉCORD PERSONAL PERMANENTE
// ==========================================

const CLAVE_RECORD = "gallitoFacheroMejorPuntuacion";

function cargarRecord() {
    try {
        return Math.max(
            0,
            Number(localStorage.getItem(CLAVE_RECORD)) || 0
        );
    } catch (error) {
        console.warn("No se pudo leer el récord:", error);
        return 0;
    }
}

let mejorPuntuacion = cargarRecord();

function actualizarRecord() {
    if (puntuacion > mejorPuntuacion) {
        mejorPuntuacion = puntuacion;

        try {
            localStorage.setItem(
                CLAVE_RECORD,
                String(mejorPuntuacion)
            );
        } catch (error) {
            console.warn("No se pudo guardar el récord:", error);
        }
    }
}

function sumarPunto() {
    puntuacion++;
    actualizarRecord();
}

// ==========================================
// ESTADO DEL JUEGO
// ==========================================

let juegoActivo = false;
let juegoPausado = false;
let pantallaActual = "inicio";

let puntuacion = 0;
let ultimoFrame = 0;

// ==========================================
// CÁMARA
// ==========================================

const camara = {
    x: 0
};

// ==========================================
// JUGADOR
// ==========================================

const jugador = {
    x: 80,
    y: PISO - 185,

    ancho: 165,
    alto: 185,

    velocidad: 5.5,
    velocidadY: 0,

    fuerzaSalto: -17,
    gravedad: 0.72,

    enSuelo: true,
    direccion: 1,

    anchoHitbox: 105,
    altoHitbox: 150
};

// ==========================================
// CONTROLES
// ==========================================

const teclas = {
    izquierda: false,
    derecha: false
};

const punterosActivos = new Map();

const esDispositivoTactil =
    ("ontouchstart" in window) ||
    navigator.maxTouchPoints > 0;

// ==========================================
// ENEMIGOS
// ==========================================

const enemigos = [];

let tiempoUltimoEnemigo = 0;
let proximoIntervalo = 1700;

const INTERVALO_MIN = 750;
const INTERVALO_MAX = 1900;

const VELOCIDAD_MIN = 2.5;
const VELOCIDAD_MAX = 6;

// ==========================================
// PROYECTILES
// ==========================================

const proyectiles = [];

const VELOCIDAD_OLOTE = 11;
const TIEMPO_DISPARO = 350;

let ultimoDisparo = 0;

// ==========================================
// IMÁGENES
// ==========================================

const imagenes = {
    gallo: new Image(),
    tlacuache: new Image(),
    olote: new Image(),
    fondo: new Image()
};

imagenes.gallo.src = "assets/gallo.png";
imagenes.tlacuache.src = "assets/tlacuache.png";
imagenes.olote.src = "assets/olote.png";
imagenes.fondo.src = "assets/fondo.png";

// ==========================================
// CARGAR IMÁGENES
// ==========================================

let imagenesCargadas = 0;
const TOTAL_IMAGENES = 4;

let juegoInicializado = false;

function comprobarCargaImagenes() {
    imagenesCargadas++;

    if (
        imagenesCargadas >= TOTAL_IMAGENES &&
        !juegoInicializado
    ) {
        juegoInicializado = true;
        iniciarJuego();
    }
}

for (const imagen of Object.values(imagenes)) {
    imagen.onload = comprobarCargaImagenes;
    imagen.onerror = () => {
        console.error("No se pudo cargar:", imagen.src);
        comprobarCargaImagenes();
    };
}

// ==========================================
// FUNCIONES GENERALES
// ==========================================

function aleatorio(min, max) {
    return Math.random() * (max - min) + min;
}

function obtenerFactorTiempo(delta) {
    const deltaLimitado = Math.min(delta, 50);
    return deltaLimitado / MILISEGUNDOS_FRAME;
}

// ==========================================
// DIFICULTAD PROGRESIVA
// ==========================================

function obtenerNivelDificultad() {
    return Math.floor(puntuacion / 10);
}

function obtenerIntervaloEnemigos() {
    const nivel = obtenerNivelDificultad();

    return Math.max(
        INTERVALO_MIN,
        INTERVALO_MAX - nivel * 90
    );
}

function obtenerVelocidadEnemigos() {
    const nivel = obtenerNivelDificultad();

    return {
        minimo: Math.min(
            VELOCIDAD_MAX,
            VELOCIDAD_MIN + nivel * 0.25
        ),

        maximo: Math.min(
            9,
            VELOCIDAD_MAX + nivel * 0.35
        )
    };
}

// ==========================================
// CONTROLES DE TECLADO
// ==========================================

document.addEventListener("keydown", (evento) => {

    if (
        evento.code === "Space" ||
        evento.code === "ArrowLeft" ||
        evento.code === "ArrowRight" ||
        evento.code === "ArrowUp"
    ) {
        evento.preventDefault();
    }

    if (pantallaActual === "inicio") {
        if (
            evento.code === "Enter" ||
            evento.code === "Space"
        ) {
            comenzarPartida();
        }
        return;
    }

    if (pantallaActual === "gameover") {
        if (
            evento.code === "KeyR" ||
            evento.code === "Enter"
        ) {
            reiniciarJuego();
        }
        return;
    }

    if (evento.code === "Escape") {
        if (juegoPausado) {
            reanudarJuego();
        } else {
            pausarJuego();
        }
        return;
    }

    if (!juegoActivo || juegoPausado) {
        return;
    }

    if (
        evento.code === "KeyA" ||
        evento.code === "ArrowLeft"
    ) {
        teclas.izquierda = true;
    }

    if (
        evento.code === "KeyD" ||
        evento.code === "ArrowRight"
    ) {
        teclas.derecha = true;
    }

    if (
        (
            evento.code === "KeyW" ||
            evento.code === "ArrowUp"
        ) &&
        !evento.repeat
    ) {
        saltar();
    }

    if (
        evento.code === "Space" &&
        !evento.repeat
    ) {
        disparar();
    }

});

document.addEventListener("keyup", (evento) => {

    if (
        evento.code === "KeyA" ||
        evento.code === "ArrowLeft"
    ) {
        teclas.izquierda = false;
    }

    if (
        evento.code === "KeyD" ||
        evento.code === "ArrowRight"
    ) {
        teclas.derecha = false;
    }

});

// ==========================================
// LIMPIAR CONTROLES
// ==========================================

function limpiarControles() {
    teclas.izquierda = false;
    teclas.derecha = false;
    punterosActivos.clear();
}

// ==========================================
// PAUSA
// ==========================================

function pausarJuego() {

    if (!juegoActivo) return;

    juegoPausado = true;
    limpiarControles();

}

function reanudarJuego() {

    if (!juegoActivo) return;

    juegoPausado = false;
    ultimoFrame = performance.now();

}

document.addEventListener("visibilitychange", () => {

    if (document.hidden) {
        pausarJuego();
    }

});

window.addEventListener("blur", pausarJuego);

// ==========================================
// SALTAR
// ==========================================

function saltar() {

    if (!juegoActivo || juegoPausado) return;
    if (!jugador.enSuelo) return;

    jugador.velocidadY = jugador.fuerzaSalto;
    jugador.enSuelo = false;

}

// ==========================================
// HITBOX DEL JUGADOR
// ==========================================

function obtenerHitboxJugador() {

    return {
        x: jugador.x +
            (jugador.ancho - jugador.anchoHitbox) / 2,

        y: jugador.y +
            (jugador.alto - jugador.altoHitbox),

        ancho: jugador.anchoHitbox,
        alto: jugador.altoHitbox
    };

}

// ==========================================
// ACTUALIZAR JUGADOR
// ==========================================

function actualizarJugador(factorTiempo) {

    const moverIzquierda =
        teclas.izquierda ||
        [...punterosActivos.values()].includes("izquierda");

    const moverDerecha =
        teclas.derecha ||
        [...punterosActivos.values()].includes("derecha");

    // Movimiento horizontal independiente del salto.

    if (moverIzquierda && !moverDerecha) {
        jugador.x -= jugador.velocidad * factorTiempo;
        jugador.direccion = -1;
    }

    if (moverDerecha && !moverIzquierda) {
        jugador.x += jugador.velocidad * factorTiempo;
        jugador.direccion = 1;
    }

    if (jugador.x < 0) {
        jugador.x = 0;
    }

    // Gravedad.

    jugador.velocidadY +=
        jugador.gravedad * factorTiempo;

    jugador.y +=
        jugador.velocidadY * factorTiempo;

    // Suelo.

    if (jugador.y + jugador.alto >= PISO) {

        jugador.y = PISO - jugador.alto;
        jugador.velocidadY = 0;
        jugador.enSuelo = true;

    }

}

// ==========================================
// CÁMARA
// ==========================================

function actualizarCamara() {

    camara.x = jugador.x - 300;

    if (camara.x < 0) {
        camara.x = 0;
    }

}

// ==========================================
// CREAR ENEMIGOS
// ==========================================

function crearEnemigo() {

    const velocidad = obtenerVelocidadEnemigos();

    enemigos.push({

        x: camara.x + ANCHO + 50,
        y: PISO - 128,

        ancho: 170,
        alto: 128,

        velocidad: aleatorio(
            velocidad.minimo,
            velocidad.maximo
        )

    });

}

// ==========================================
// ACTUALIZAR ENEMIGOS
// ==========================================

function actualizarEnemigos(factorTiempo) {

    const ahora = Date.now();

    proximoIntervalo = aleatorio(
        obtenerIntervaloEnemigos(),
        Math.min(
            INTERVALO_MAX,
            obtenerIntervaloEnemigos() + 450
        )
    );

    if (
        ahora - tiempoUltimoEnemigo >=
        proximoIntervalo
    ) {

        crearEnemigo();
        tiempoUltimoEnemigo = ahora;

    }

    for (const enemigo of enemigos) {

        enemigo.x -= enemigo.velocidad * factorTiempo;

    }

    for (let i = enemigos.length - 1; i >= 0; i--) {

        if (
            enemigos[i].x + enemigos[i].ancho <
            camara.x - 150
        ) {
            enemigos.splice(i, 1);
        }

    }

}

// ==========================================
// DISPARAR OLOTES
// ==========================================

function disparar() {

    if (!juegoActivo || juegoPausado) return;

    const ahora = Date.now();

    if (ahora - ultimoDisparo < TIEMPO_DISPARO) {
        return;
    }

    ultimoDisparo = ahora;

    const direccion = jugador.direccion;

    proyectiles.push({

        x: direccion === 1
            ? jugador.x + jugador.ancho - 10
            : jugador.x - 60,

        y: jugador.y + 75,

        ancho: 60,
        alto: 45,

        velocidad: VELOCIDAD_OLOTE * direccion

    });

}

// ==========================================
// ACTUALIZAR PROYECTILES
// ==========================================

function actualizarProyectiles(factorTiempo) {

    for (const proyectil of proyectiles) {

        proyectil.x +=
            proyectil.velocidad * factorTiempo;

    }

    for (let i = proyectiles.length - 1; i >= 0; i--) {

        if (
            proyectiles[i].x + proyectiles[i].ancho <
                camara.x - 100 ||

            proyectiles[i].x >
                camara.x + ANCHO + 100
        ) {
            proyectiles.splice(i, 1);
        }

    }

}

// ==========================================
// DETECTAR COLISIONES
// ==========================================

function hayColision(a, b) {

    return (
        a.x < b.x + b.ancho &&
        a.x + a.ancho > b.x &&
        a.y < b.y + b.alto &&
        a.y + a.alto > b.y
    );

}

// ==========================================
// COLISIONES DE PROYECTILES
// ==========================================

function comprobarColisionesProyectiles() {

    for (let i = proyectiles.length - 1; i >= 0; i--) {

        const proyectil = proyectiles[i];
        let impacto = false;

        for (let j = enemigos.length - 1; j >= 0; j--) {

            if (hayColision(proyectil, enemigos[j])) {

                enemigos.splice(j, 1);
                sumarPunto();

                impacto = true;
                break;

            }

        }

        if (impacto) {
            proyectiles.splice(i, 1);
        }

    }

}

// ==========================================
// COLISIONES DEL JUGADOR
// ==========================================

function comprobarColisionesJugador() {

    const hitbox = obtenerHitboxJugador();

    // Posición inferior del jugador antes del movimiento.
    const pieAnterior =
        jugador.y + jugador.alto -
        jugador.velocidadY;

    for (let i = enemigos.length - 1; i >= 0; i--) {

        const enemigo = enemigos[i];

        if (!hayColision(hitbox, enemigo)) {
            continue;
        }

        const estabaCayendo =
            jugador.velocidadY > 0;

        const veniaDesdeArriba =
            pieAnterior <= enemigo.y + 22;

        const aterrizoEncima =
            estabaCayendo && veniaDesdeArriba;

        if (aterrizoEncima) {

            // Elimina al tlacuache.
            enemigos.splice(i, 1);

            sumarPunto();

            // Rebote después de aplastarlo.
            jugador.velocidadY = -11;
            jugador.enSuelo = false;

        } else {

            // Cualquier otro contacto es mortal.
            terminarJuego();
            return;

        }

    }

}

// ==========================================
// TERMINAR JUEGO
// ==========================================

function terminarJuego() {

    actualizarRecord();

    juegoActivo = false;
    juegoPausado = false;
    pantallaActual = "gameover";

    limpiarControles();

}

// ==========================================
// REINICIAR JUEGO
// ==========================================

function comenzarPartida() {
    reiniciarJuego();
}

function reiniciarJuego() {

    jugador.x = 80;
    jugador.y = PISO - jugador.alto;

    jugador.velocidadY = 0;
    jugador.enSuelo = true;
    jugador.direccion = 1;

    camara.x = 0;

    enemigos.length = 0;
    proyectiles.length = 0;

    puntuacion = 0;

    tiempoUltimoEnemigo = Date.now();

    proximoIntervalo = aleatorio(
        INTERVALO_MIN,
        INTERVALO_MAX
    );

    ultimoDisparo = 0;

    limpiarControles();

    juegoActivo = true;
    juegoPausado = false;
    pantallaActual = "juego";

    ultimoFrame = performance.now();

}

// ==========================================
// DIBUJAR FONDO
// ==========================================

function dibujarFondo() {

    const desplazamiento = camara.x % ANCHO;

    if (!imagenes.fondo.complete || !imagenes.fondo.naturalWidth) {
        ctx.fillStyle = "#222";
        ctx.fillRect(0, 0, ANCHO, ALTO);
        return;
    }

    ctx.drawImage(
        imagenes.fondo,
        -desplazamiento,
        0,
        ANCHO,
        ALTO
    );

    ctx.drawImage(
        imagenes.fondo,
        ANCHO - desplazamiento,
        0,
        ANCHO,
        ALTO
    );

}

// ==========================================
// DIBUJAR JUGADOR
// ==========================================

function dibujarJugador() {

    const posicionPantalla = jugador.x - camara.x;

    ctx.save();

    if (jugador.direccion === -1) {

        ctx.translate(
            posicionPantalla + jugador.ancho,
            jugador.y
        );

        ctx.scale(-1, 1);

        ctx.drawImage(
            imagenes.gallo,
            0,
            0,
            jugador.ancho,
            jugador.alto
        );

    } else {

        ctx.drawImage(
            imagenes.gallo,
            posicionPantalla,
            jugador.y,
            jugador.ancho,
            jugador.alto
        );

    }

    ctx.restore();

}

// ==========================================
// DIBUJAR ENEMIGOS
// ==========================================

function dibujarEnemigos() {

    for (const enemigo of enemigos) {

        ctx.drawImage(
            imagenes.tlacuache,
            enemigo.x - camara.x,
            enemigo.y,
            enemigo.ancho,
            enemigo.alto
        );

    }

}

// ==========================================
// DIBUJAR PROYECTILES
// ==========================================

function dibujarProyectiles() {

    for (const proyectil of proyectiles) {

        const x = proyectil.x - camara.x;

        ctx.save();

        if (proyectil.velocidad < 0) {

            ctx.translate(
                x + proyectil.ancho,
                proyectil.y
            );

            ctx.scale(-1, 1);

            ctx.drawImage(
                imagenes.olote,
                0,
                0,
                proyectil.ancho,
                proyectil.alto
            );

        } else {

            ctx.drawImage(
                imagenes.olote,
                x,
                proyectil.y,
                proyectil.ancho,
                proyectil.alto
            );

        }

        ctx.restore();

    }

}

// ==========================================
// DIBUJAR PUNTUACIÓN
// ==========================================

function dibujarPuntuacion() {

    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(20, 20, 285, 100);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 27px Arial";

    ctx.textAlign = "left";

    ctx.fillText(
        "Puntos: " + puntuacion,
        40,
        57
    );

    ctx.fillStyle = "#f0bd45";
    ctx.font = "bold 22px Arial";

    ctx.fillText(
        "Récord: " + mejorPuntuacion,
        40,
        96
    );

}

// ==========================================
// DIBUJAR BOTONES MÓVILES
// ==========================================

function dibujarBoton(x, y, texto, activo = false) {

    ctx.fillStyle = activo
        ? "rgba(240,189,69,0.75)"
        : "rgba(0,0,0,0.50)";

    ctx.beginPath();
    ctx.arc(x, y, 48, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "white";
    ctx.font = "bold 30px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(texto, x, y);

    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

}

function dibujarControlesMoviles() {

    if (
        !esDispositivoTactil ||
        pantallaActual !== "juego"
    ) {
        return;
    }

    const izquierdaActiva =
        [...punterosActivos.values()].includes("izquierda");

    const derechaActiva =
        [...punterosActivos.values()].includes("derecha");

    const saltarActivo =
        [...punterosActivos.values()].includes("saltar");

    const dispararActivo =
        [...punterosActivos.values()].includes("disparar");

    dibujarBoton(75, 615, "◀", izquierdaActiva);
    dibujarBoton(185, 615, "▶", derechaActiva);

    // Salto en la posición original.
    dibujarBoton(1090, 615, "↑", saltarActivo);

    // Disparo elevado para evitar la obstrucción de Netlify.
    dibujarBoton(1200, 500, "●", dispararActivo);

}

// ==========================================
// PANTALLA DE INICIO
// ==========================================

function dibujarPantallaInicio() {

    dibujarFondo();

    ctx.fillStyle = "rgba(0,0,0,0.48)";
    ctx.fillRect(0, 0, ANCHO, ALTO);

    ctx.textAlign = "center";

    ctx.fillStyle = "#f0bd45";
    ctx.font = "bold 62px Arial";

    ctx.fillText(
        "EL GALLITO FACHERO",
        ANCHO / 2,
        105
    );

    ctx.drawImage(
        imagenes.gallo,
        490,
        145,
        300,
        330
    );

    ctx.fillStyle = "#a77b35";
    ctx.fillRect(490, 525, 300, 85);

    ctx.strokeStyle = "#f0bd45";
    ctx.lineWidth = 4;
    ctx.strokeRect(490, 525, 300, 85);

    ctx.fillStyle = "white";
    ctx.font = "bold 36px Arial";

    ctx.fillText(
        "INICIAR",
        ANCHO / 2,
        580
    );

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 22px Arial";

    ctx.fillText(
        "Récord personal: " + mejorPuntuacion,
        ANCHO / 2,
        660
    );

    ctx.textAlign = "left";

}

// ==========================================
// GAME OVER
// ==========================================

function dibujarGameOver() {

    if (pantallaActual !== "gameover") return;

    ctx.fillStyle = "rgba(0,0,0,0.82)";
    ctx.fillRect(0, 0, ANCHO, ALTO);

    ctx.textAlign = "center";

    ctx.fillStyle = "#f0bd45";
    ctx.font = "bold 75px Arial";

    ctx.fillText(
        "GAME OVER",
        ANCHO / 2,
        220
    );

    ctx.fillStyle = "white";
    ctx.font = "bold 38px Arial";

    ctx.fillText(
        "Puntaje final: " + puntuacion,
        ANCHO / 2,
        300
    );

    ctx.fillStyle = "#f0bd45";
    ctx.font = "bold 34px Arial";

    ctx.fillText(
        "MEJOR PUNTUACIÓN: " + mejorPuntuacion,
        ANCHO / 2,
        365
    );

    ctx.fillStyle = "#a77b35";
    ctx.fillRect(440, 430, 400, 90);

    ctx.strokeStyle = "#f0bd45";
    ctx.lineWidth = 4;
    ctx.strokeRect(440, 430, 400, 90);

    ctx.fillStyle = "white";
    ctx.font = "bold 30px Arial";

    ctx.fillText(
        "VOLVER A JUGAR",
        ANCHO / 2,
        485
    );

    ctx.textAlign = "left";

}

// ==========================================
// BOTÓN DE PAUSA
// ==========================================

function dibujarBotonPausa() {

    if (pantallaActual !== "juego") return;

    ctx.fillStyle = "rgba(0,0,0,0.58)";
    ctx.fillRect(1130, 18, 125, 65);

    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 3;
    ctx.strokeRect(1130, 18, 125, 65);

    ctx.fillStyle = "white";
    ctx.font = "bold 25px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText("Ⅱ", 1192, 50);

    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";

}

// ==========================================
// PANTALLA DE PAUSA
// ==========================================

function dibujarPausa() {

    if (!juegoPausado || pantallaActual !== "juego") {
        return;
    }

    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(0, 0, ANCHO, ALTO);

    ctx.textAlign = "center";

    ctx.fillStyle = "#f0bd45";
    ctx.font = "bold 75px Arial";

    ctx.fillText(
        "PAUSA",
        ANCHO / 2,
        280
    );

    ctx.fillStyle = "#a77b35";
    ctx.fillRect(490, 365, 300, 85);

    ctx.strokeStyle = "#f0bd45";
    ctx.lineWidth = 4;
    ctx.strokeRect(490, 365, 300, 85);

    ctx.fillStyle = "white";
    ctx.font = "bold 32px Arial";

    ctx.fillText(
        "CONTINUAR",
        ANCHO / 2,
        420
    );

    ctx.font = "23px Arial";

    ctx.fillText(
        "También puedes presionar ESC",
        ANCHO / 2,
        500
    );

    ctx.textAlign = "left";

}

// ==========================================
// DIBUJAR TODO
// ==========================================

function dibujar() {

    if (pantallaActual === "inicio") {
        dibujarPantallaInicio();
        return;
    }

    dibujarFondo();
    dibujarEnemigos();
    dibujarProyectiles();
    dibujarJugador();
    dibujarPuntuacion();
    dibujarControlesMoviles();
    dibujarBotonPausa();
    dibujarGameOver();
    dibujarPausa();

}

// ==========================================
// CONTROLES TÁCTILES
// ==========================================

function obtenerPosicionToque(evento) {

    const rect = canvas.getBoundingClientRect();

    return {

        x: (evento.clientX - rect.left) *
            (ANCHO / rect.width),

        y: (evento.clientY - rect.top) *
            (ALTO / rect.height)

    };

}

function detectarBotonMovil(x, y) {

    if (y < 545) {

        // Zona elevada de disparo.
        if (
            x >= 1140 &&
            x <= 1260 &&
            y >= 435
        ) {
            return "disparar";
        }

        return null;
    }

    if (x < 130) {
        return "izquierda";
    }

    if (x < 250) {
        return "derecha";
    }

    if (x >= 1030 && x < 1145) {
        return "saltar";
    }

    // Se conserva también la zona inferior derecha
    // como respaldo para pantallas táctiles.
    if (x >= 1145) {
        return "disparar";
    }

    return null;

}

// ==========================================
// EVENTOS TÁCTILES Y MOUSE
// ==========================================

canvas.addEventListener("pointerdown", (evento) => {

    evento.preventDefault();

    if (canvas.setPointerCapture) {
        canvas.setPointerCapture(evento.pointerId);
    }

    const posicion = obtenerPosicionToque(evento);

    // Inicio.
    if (pantallaActual === "inicio") {

        if (
            posicion.x >= 450 &&
            posicion.x <= 830 &&
            posicion.y >= 510 &&
            posicion.y <= 625
        ) {
            comenzarPartida();
        }

        return;
    }

    // Game Over.
    if (pantallaActual === "gameover") {

        if (
            posicion.x >= 420 &&
            posicion.x <= 860 &&
            posicion.y >= 415 &&
            posicion.y <= 535
        ) {
            reiniciarJuego();
        }

        return;
    }

    // Pausa.
    if (juegoPausado) {

        if (
            posicion.x >= 470 &&
            posicion.x <= 810 &&
            posicion.y >= 350 &&
            posicion.y <= 465
        ) {
            reanudarJuego();
        }

        return;
    }

    // Botón de pausa.
    if (
        posicion.x >= 1120 &&
        posicion.x <= 1265 &&
        posicion.y >= 10 &&
        posicion.y <= 95
    ) {
        pausarJuego();
        return;
    }

    if (!juegoActivo) return;

    const boton = detectarBotonMovil(
        posicion.x,
        posicion.y
    );

    if (!boton) return;

    if (
        boton === "izquierda" ||
        boton === "derecha"
    ) {
        punterosActivos.set(
            evento.pointerId,
            boton
        );
    }

    if (boton === "saltar") {

        punterosActivos.set(
            evento.pointerId,
            "saltar"
        );

        saltar();

    }

    if (boton === "disparar") {

        punterosActivos.set(
            evento.pointerId,
            "disparar"
        );

        disparar();

    }

});

function liberarPuntero(evento) {
    punterosActivos.delete(evento.pointerId);
}

canvas.addEventListener("pointerup", liberarPuntero);
canvas.addEventListener("pointercancel", liberarPuntero);
canvas.addEventListener("lostpointercapture", liberarPuntero);

canvas.addEventListener("contextmenu", (evento) => {
    evento.preventDefault();
});

// ==========================================
// ACTUALIZAR TODO
// ==========================================

function actualizar(factorTiempo) {

    if (!juegoActivo || juegoPausado) return;

    actualizarJugador(factorTiempo);

    actualizarCamara();

    actualizarEnemigos(factorTiempo);

    actualizarProyectiles(factorTiempo);

    comprobarColisionesProyectiles();

    comprobarColisionesJugador();

}

// ==========================================
// BUCLE PRINCIPAL
// ==========================================

function bucleJuego(tiempoActual) {

    if (!ultimoFrame) {
        ultimoFrame = tiempoActual;
    }

    const delta = tiempoActual - ultimoFrame;

    ultimoFrame = tiempoActual;

    const factorTiempo = obtenerFactorTiempo(delta);

    actualizar(factorTiempo);

    dibujar();

    requestAnimationFrame(bucleJuego);

}

// ==========================================
// INICIAR JUEGO
// ==========================================

function iniciarJuego() {

    juegoActivo = false;
    juegoPausado = false;
    pantallaActual = "inicio";

    ultimoFrame = performance.now();

    requestAnimationFrame(bucleJuego);

}
