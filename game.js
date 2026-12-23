const canvas = document.getElementById("pantalla");
const ctx = canvas.getContext("2d");
canvas.style.touchAction = "none";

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
// DESPLAZAMIENTO DE INSTRUCCIONES
let desplazamientoInstrucciones = 0;
const MAX_SCROLL_INSTRUCCIONES = 300;
let punteroInstrucciones = null;

let puntuacion = 0;
let ultimoFrame = 0;

// Resistencia: empieza a bajar tras 7 s sin desplazamiento.
const RESISTENCIA_MAXIMA = 100;
const TIEMPO_INMOVILIDAD = 7000;
const TIEMPO_RECUPERACION = 18000;
const TIEMPO_AGOTAMIENTO = 12000;
let resistencia = RESISTENCIA_MAXIMA;
let ultimoMovimientoReal = Date.now();
let ultimoTiempoResistencia = Date.now();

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
    x: 450,
    y: PISO - 185,

    ancho: 165,
    alto: 185,

    velocidad: 5.5,
    velocidadY: 0,

    fuerzaSalto: -17,
    gravedad: 0.72,

    enSuelo: true,
    direccion: 1,
    saltosRealizados: 0,
    maxSaltos: 2,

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

// El Doom y los obstáculos tienen temporizadores independientes.
let tiempoUltimoDoom = 0;
let proximoIntervaloDoom = 8500;
let tiempoUltimoObstaculo = 0;
let proximoIntervaloObstaculo = 5000;

const INTERVALO_MIN = 750;
const INTERVALO_MAX = 1900;

const VELOCIDAD_MIN = 2.5;
const VELOCIDAD_MAX = 6;

// ==========================================
// PROYECTILES
// ==========================================

const proyectiles = [];

const VELOCIDAD_OLOTE = 11;
const TIEMPO_DISPARO = 280;

let ultimoDisparo = 0;

// ==========================================
// IMÁGENES
// ==========================================

const imagenes = {
    gallo: new Image(),
    tlacuache: new Image(),
    tlacuacheSalto: new Image(),
    tlacuacheDoom: new Image(),
    obstaculo: new Image(),
    olote: new Image(),
    fondo: new Image()
};

imagenes.gallo.src = "assets/gallo.png";
imagenes.tlacuache.src = "assets/tlacuache.png";
imagenes.tlacuacheSalto.src = "assets/tlacuachesalto.png";
imagenes.tlacuacheDoom.src = "assets/tlacuachedoom.png";
imagenes.obstaculo.src = "assets/obstaculo.png";
imagenes.olote.src = "assets/olote.png";
imagenes.fondo.src = "assets/fondo.png";

// ==========================================
// CARGAR IMÁGENES
// ==========================================

let imagenesCargadas = 0;
const TOTAL_IMAGENES = Object.keys(imagenes).length;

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
        if (evento.code === "Enter" || evento.code === "Space") {
            comenzarPartida();
        }
        return;
    }

    if (pantallaActual === "instrucciones") {
        if (evento.code === "Escape" || evento.code === "Backspace") {
            pantallaActual = "inicio";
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

    if (jugador.saltosRealizados >= jugador.maxSaltos) return;

    jugador.velocidadY = jugador.fuerzaSalto;
    jugador.enSuelo = false;

    jugador.saltosRealizados++;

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

    const moverIzquierda = teclas.izquierda ||
        [...punterosActivos.values()].includes("izquierda");
    const moverDerecha = teclas.derecha ||
        [...punterosActivos.values()].includes("derecha");
    const xAntesDeMover = jugador.x;

    if (moverIzquierda && !moverDerecha) {
        jugador.x -= jugador.velocidad * factorTiempo;
        jugador.direccion = -1;
    } else if (moverDerecha && !moverIzquierda) {
        jugador.x += jugador.velocidad * factorTiempo;
        jugador.direccion = 1;
    }

    if (jugador.x < 0) jugador.x = 0;
    jugador.estaCorriendo = Math.abs(jugador.x - xAntesDeMover) > 0.1;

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
    //Restablecer saltos realizados al tocar el suelo
        jugador.saltosRealizados = 0;
    }

}

// ==========================================
// CÁMARA
// ==========================================

function actualizarCamara() {

    camara.x = jugador.x - 450;

    if (camara.x < 0) {
        camara.x = 0;
    }

}

// ==========================================
// CREAR TLACUACHES Y OBSTÁCULOS
// ==========================================

function crearEnemigo(tipoForzado = null) {

    const velocidadBase = obtenerVelocidadEnemigos();

    const tipo = tipoForzado ||
        (Math.random() < 0.58 ? "normal" : "salto");

    const direccionAparicion = jugador.direccion;

    const dimensiones = {
        normal: { ancho: 170, alto: 128 },
        salto: { ancho: 170, alto: 128 },
        doom: {
            ancho: jugador.ancho * 1.3,
            alto: jugador.alto * 1.3
        }
    }[tipo];

    if (!dimensiones) {
        console.error("Tipo de enemigo desconocido:", tipo);
        return;
    }

    const x = direccionAparicion === 1
        ? camara.x + ANCHO + 350
        : Math.max(0, camara.x - dimensiones.ancho - 350);

    const velocidadAleatoria = aleatorio(
        velocidadBase.minimo,
        velocidadBase.maximo
    );

    const velocidadFinal = velocidadAleatoria *
        0.9 *
        (tipo === "doom" ? 0.92 : 1);

    enemigos.push({
        tipo,
        x,
        y: PISO - dimensiones.alto,
        ancho: dimensiones.ancho,
        alto: dimensiones.alto,
        velocidad: velocidadFinal,
        direccion: direccionAparicion === 1 ? -1 : 1,
        vida: tipo === "doom" ? 3 : 1
    });

}

function crearObstaculo() {
    const ancho = jugador.ancho * 0.40;
    const alto = jugador.alto * 0.40;
    const distancia = aleatorio(620, 850);

    // El obstáculo se coloca en el mundo, apoyado en el suelo.
    // No se desplaza por sí mismo: la cámara y el movimiento del gallito
    // producen la sensación de avance.
    let x;
    if (jugador.direccion === 1) {
        x = jugador.x + distancia;
    } else {
        // No se generan obstáculos detrás del límite izquierdo del mundo.
        if (jugador.x < distancia + 80) return;
        x = jugador.x - distancia;
    }

    enemigos.push({
        tipo: "obstaculo",
        x,
        y: PISO - alto,
        ancho,
        alto,
        velocidad: 0,
        direccion: 0,
        vida: 1
    });
}

// ==========================================
// ACTUALIZAR TLACUACHES Y OBSTÁCULOS
// ==========================================

function actualizarEnemigos(factorTiempo) {
    const ahora = Date.now();
    const nivel = obtenerNivelDificultad();

    // Tlacuaches normales y saltadores: aparición regular.
    if (ahora - tiempoUltimoEnemigo >= proximoIntervalo) {
        crearEnemigo();
        tiempoUltimoEnemigo = ahora;
        proximoIntervalo = aleatorio(
            obtenerIntervaloEnemigos(),
            Math.min(INTERVALO_MAX + 450, obtenerIntervaloEnemigos() + 450)
        );
    }

    // Doom: temporizador independiente y mucho más largo.
    const hayDoom = enemigos.some(enemigo => enemigo.tipo === "doom");
    if (
        !hayDoom &&
        ahora - tiempoUltimoDoom >= proximoIntervaloDoom
    ) {
        crearEnemigo("doom");
        tiempoUltimoDoom = ahora;
        proximoIntervaloDoom = aleatorio(
            Math.max(8500, obtenerIntervaloEnemigos() * 3.2),
            Math.max(11500, obtenerIntervaloEnemigos() * 4.2)
        );
    }

    // Obstáculos: uno solo a la vez, en intervalos aleatorios.
    const hayObstaculo = enemigos.some(enemigo => enemigo.tipo === "obstaculo");
    if (
        !hayObstaculo &&
        ahora - tiempoUltimoObstaculo >= proximoIntervaloObstaculo
    ) {
        crearObstaculo();
        tiempoUltimoObstaculo = ahora;
        proximoIntervaloObstaculo = aleatorio(4500, 8500);
    }

    // Los tlacuaches se mueven hacia el gallito; los obstáculos permanecen
    // fijos sobre el suelo y solo pasan de pantalla con el desplazamiento.
    for (const enemigo of enemigos) {
        if (enemigo.tipo !== "obstaculo") {
            enemigo.x += enemigo.velocidad * enemigo.direccion * factorTiempo;
        }
    }

    // Retirar elementos que ya quedaron fuera de la zona visible.
    // Retirar enemigos cuando estén realmente lejos de la pantalla.
for (let i = enemigos.length - 1; i >= 0; i--) {
    const enemigo = enemigos[i];

    if (
        enemigo.x + enemigo.ancho < camara.x - 500 ||
        enemigo.x > camara.x + ANCHO + 500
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
            const enemigo = enemigos[j];
            if (!hayColision(proyectil, enemigo)) continue;

            // Los obstáculos y tlacuaches saltadores son inmunes a los olotes.
            if (enemigo.tipo === "obstaculo" || enemigo.tipo === "salto") {
                continue;
            }

            if (enemigo.tipo === "doom") {
                enemigo.vida--;
                if (enemigo.vida <= 0) {
                    enemigos.splice(j, 1);
                    sumarPunto();
                }
            } else {
                enemigos.splice(j, 1);
                sumarPunto();
            }
            impacto = true;
            break;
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
    const pieAnterior = jugador.y + jugador.alto - jugador.velocidadY;

    for (let i = enemigos.length - 1; i >= 0; i--) {
        const enemigo = enemigos[i];

        // El obstáculo solo daña en el 80% central de su imagen.
        if (enemigo.tipo === "obstaculo") {
            const zonaDanio = {
                x: enemigo.x + enemigo.ancho * 0.30,
                y: enemigo.y,
                ancho: enemigo.ancho * 0.40,
                alto: enemigo.alto
            };

            if (!hayColision(hitbox, zonaDanio)) continue;

            // Si el gallito todavía está por encima del obstáculo, puede
            // continuar el salto. La colisión ocurre al entrar en su altura.
            const pieJugador = jugador.y + jugador.alto;
            const siguePorEncima =
                jugador.velocidadY >= 0 &&
                pieJugador <= enemigo.y + 14;

            if (siguePorEncima) continue;

            terminarJuego();
            return;
        }

        if (!hayColision(hitbox, enemigo)) continue;

        const estabaCayendo = jugador.velocidadY > 0;
        const veniaDesdeArriba = pieAnterior <= enemigo.y + 24;
        const aterrizoEncima = estabaCayendo && veniaDesdeArriba;

        if (
            aterrizoEncima &&
            (enemigo.tipo === "normal" || enemigo.tipo === "salto")
        ) {
            enemigos.splice(i, 1);
            sumarPunto();
            jugador.velocidadY = -11;
            jugador.enSuelo = false;
        } else {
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

    jugador.x = 450;
    jugador.y = PISO - jugador.alto;

    jugador.velocidadY = 0;
    jugador.enSuelo = true;
    jugador.direccion = 1;
    jugador.saltosRealizados = 0;
    jugador.estaCorriendo = false;

    camara.x = 0;

    enemigos.length = 0;
    proyectiles.length = 0;

    puntuacion = 0;

    tiempoUltimoEnemigo = Date.now();
    tiempoUltimoDoom = Date.now();
    tiempoUltimoObstaculo = Date.now();
    ultimoMovimientoReal = Date.now();
    ultimoTiempoResistencia = Date.now();
    resistencia = RESISTENCIA_MAXIMA;

    proximoIntervalo = aleatorio(
        INTERVALO_MIN,
        INTERVALO_MAX
    );
    proximoIntervaloDoom = aleatorio(8500, 11500);
    proximoIntervaloObstaculo = aleatorio(4500, 8500);

    ultimoDisparo = 0;
    resistencia = RESISTENCIA_MAXIMA;
    ultimoMovimientoReal = Date.now();
    ultimoTiempoResistencia = Date.now();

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
        const sprites = {
            normal: imagenes.tlacuache,
            salto: imagenes.tlacuacheSalto,
            doom: imagenes.tlacuacheDoom,
            obstaculo: imagenes.obstaculo
        };
        const sprite = sprites[enemigo.tipo] || imagenes.tlacuache;
        if (sprite.complete && sprite.naturalWidth) {
            ctx.save();
            if (enemigo.direccion > 0) {
                ctx.translate(enemigo.x - camara.x + enemigo.ancho, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(sprite, 0, enemigo.y, enemigo.ancho, enemigo.alto);
            } else {
                ctx.drawImage(sprite, enemigo.x - camara.x, enemigo.y, enemigo.ancho, enemigo.alto);
            }
            ctx.restore();
        }
        if (enemigo.tipo === "doom") {
            const x = enemigo.x - camara.x;
            const anchoBarra = enemigo.ancho * 0.72;
            const altoBarra = 10;
            const barraX = x + (enemigo.ancho - anchoBarra) / 2;
            const barraY = Math.max(8, enemigo.y - 18);
            ctx.fillStyle = "rgba(0,0,0,0.8)";
            ctx.fillRect(barraX, barraY, anchoBarra, altoBarra);
            ctx.fillStyle = "#e53935";
            ctx.fillRect(barraX, barraY, anchoBarra * (enemigo.vida / 3), altoBarra);
            ctx.strokeStyle = "white";
            ctx.lineWidth = 2;
            ctx.strokeRect(barraX, barraY, anchoBarra, altoBarra);
        }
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
// RESISTENCIA DEL GALLITO
// ==========================================

function actualizarResistencia() {
    const ahora = Date.now();
    const delta = Math.max(0, ahora - ultimoTiempoResistencia);
    ultimoTiempoResistencia = ahora;

    const corriendo = Boolean(jugador.estaCorriendo);

    if (corriendo) {
        ultimoMovimientoReal = ahora;
        resistencia = Math.min(RESISTENCIA_MAXIMA, resistencia + (delta / TIEMPO_RECUPERACION) * RESISTENCIA_MAXIMA);
    } else if (ahora - ultimoMovimientoReal > TIEMPO_INMOVILIDAD) {
        resistencia = Math.max(0, resistencia - (delta / TIEMPO_AGOTAMIENTO) * RESISTENCIA_MAXIMA);
    }

    if (resistencia <= 0) terminarJuego();
}

function dibujarBarraResistencia() {
    const x = 20, y = 130, ancho = 285, alto = 18;
    ctx.fillStyle = "rgba(0,0,0,0.68)";
    ctx.fillRect(x - 8, y - 25, ancho + 16, 54);
    ctx.fillStyle = "white";
    ctx.font = "bold 17px Arial";
    ctx.textAlign = "left";
    ctx.fillText("RESISTENCIA", x, y - 7);
    ctx.fillStyle = "#333";
    ctx.fillRect(x, y, ancho, alto);
    ctx.fillStyle = resistencia > 50 ? "#45c46a" : resistencia > 25 ? "#f0bd45" : "#e53935";
    ctx.fillRect(x, y, ancho * (resistencia / RESISTENCIA_MAXIMA), alto);
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, ancho, alto);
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
    ctx.fillText("Récord personal: " + mejorPuntuacion, ANCHO / 2, 660);

    // Acceso a instrucciones en la esquina superior derecha.
    ctx.fillStyle = "#a77b35";
    ctx.fillRect(1030, 25, 220, 58);
    ctx.strokeStyle = "#f0bd45";
    ctx.lineWidth = 3;
    ctx.strokeRect(1030, 25, 220, 58);
    ctx.fillStyle = "white";
    ctx.font = "bold 22px Arial";
    ctx.fillText("INSTRUCCIONES", 1140, 62);
    ctx.textAlign = "left";

}

// ==========================================
// PANTALLA DE INSTRUCCIONES
// ==========================================

function dibujarPantallaInstrucciones() {
    dibujarFondo();

    ctx.fillStyle = "rgba(0,0,0,0.86)";
    ctx.fillRect(0, 0, ANCHO, ALTO);

    // TÍTULO FIJO
    ctx.textAlign = "center";
    ctx.fillStyle = "#f0bd45";
    ctx.font = "bold 48px Arial";
    ctx.fillText("¿CÓMO JUGAR?", ANCHO / 2, 65);

    // ÁREA DESPLAZABLE
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 85, ANCHO, 450);
    ctx.clip();
    ctx.translate(0, -desplazamientoInstrucciones);

    // TARJETAS
    const tarjetas = [
        // FILA SUPERIOR
        {
            x: 55, y: 100, w: 350, h: 195,
            img: imagenes.tlacuache,
            titulo: "TLACUACHE NORMAL",
            lineas: ["Se elimina con un olotazo", "o aplastándolo desde arriba."]
        },
        {
            x: 465, y: 100, w: 350, h: 195,
            img: imagenes.tlacuacheDoom,
            titulo: "TLACUACHE DOOM",
            lineas: ["Necesita 3 olotazos.", "Observa su barra de vida."]
        },
        {
            x: 875, y: 100, w: 350, h: 195,
            img: imagenes.tlacuacheSalto,
            titulo: "TLACUACHE SALTADOR",
            lineas: ["Solo se elimina aplastándolo", "desde arriba. Es inmune al olote."]
        },

        // FILA INFERIOR
        {
            x: 55, y: 315, w: 350, h: 195,
            img: imagenes.obstaculo,
            titulo: "OBSTÁCULO",
            lineas: ["No se puede destruir.", "Debes saltarlo y evitarlo."]
        },
        {
            x: 465, y: 315, w: 350, h: 195,
            img: imagenes.olote,
            titulo: "OLOTE",
            lineas: ["Dispara olotes para eliminar", "a los tlacuaches normales y doom."]
        },
        {
            x: 875, y: 315, w: 350, h: 195,
            img: imagenes.gallo,
            titulo: "GALLITO FACHERO",
            lineas: [
                "Evita a los tlacuaches y obstáculos.",
                "Salta y dispara olotes para sobrevivir.",
                "Puedes realizar un segundo salto en el aire."
            ]
        }
    ];

    // DIBUJAR TARJETAS
    for (const t of tarjetas) {
        ctx.fillStyle = "rgba(255,255,255,0.10)";
        ctx.fillRect(t.x, t.y, t.w, t.h);

        ctx.strokeStyle = "rgba(240,189,69,0.9)";
        ctx.lineWidth = 2;
        ctx.strokeRect(t.x, t.y, t.w, t.h);

        if (t.img.complete && t.img.naturalWidth) {
            const ratio = Math.min(
                190 / t.img.naturalWidth,
                95 / t.img.naturalHeight
            );

            const iw = t.img.naturalWidth * ratio;
            const ih = t.img.naturalHeight * ratio;

            ctx.drawImage(
                t.img,
                t.x + (t.w - iw) / 2,
                t.y + 8 + (95 - ih) / 2,
                iw,
                ih
            );
        }

        ctx.fillStyle = "#f0bd45";
        ctx.font = "bold 18px Arial";
        ctx.textAlign = "center";
        ctx.fillText(t.titulo, t.x + t.w / 2, t.y + 125);

        ctx.fillStyle = "white";
        ctx.font = "15px Arial";

        t.lineas.forEach((linea, i) => {
            ctx.fillText(
                linea,
                t.x + t.w / 2,
                t.y + 151 + (i * 17)
            );
        });
    }

    // CONTROLES: SEGUNDA SECCIÓN
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(90, 550, 1100, 190);

    ctx.strokeStyle = "rgba(240,189,69,0.9)";
    ctx.lineWidth = 2;
    ctx.strokeRect(90, 550, 1100, 190);

    ctx.textAlign = "left";
    ctx.fillStyle = "#f0bd45";
    ctx.font = "bold 24px Arial";
    ctx.fillText("CONTROLES", 120, 590);

    ctx.fillStyle = "white";
    ctx.font = "19px Arial";

    ctx.fillText(
        "PC: A / ← mover a la izquierda   |   D / → mover a la derecha",
        120, 625
    );

    ctx.fillText(
        "W / ↑ saltar   |   ESPACIO disparar olotes   |   ESC pausar",
        120, 655
    );

    ctx.fillText(
        "MÓVIL: usa los botones en pantalla. Puedes moverte, saltar y disparar simultáneamente.",
        120, 685
    );

    ctx.fillStyle = "#f0bd45";
    ctx.font = "bold 21px Arial";
    ctx.fillText("RESISTENCIA", 120, 720);

    ctx.fillStyle = "white";
    ctx.font = "17px Arial";
    ctx.fillText(
        "Tras 7 segundos inmóvil comienza a bajar. Corre continuamente unos 18 segundos para recuperarla por completo.",
        300, 720
    );
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px Arial";
    ctx.textAlign = "left";
    ctx.fillText("Desliza hacia abajo para saber más", 110, 580);
    // FIN DEL ÁREA DESPLAZABLE
    ctx.restore();

    // BOTÓN VOLVER FIJO
    ctx.fillStyle = "#a77b35";
    ctx.fillRect(490, 610, 300, 70);

    ctx.strokeStyle = "#f0bd45";
    ctx.lineWidth = 3;
    ctx.strokeRect(490, 610, 300, 70);

    ctx.textAlign = "center";
    ctx.fillStyle = "white";
    ctx.font = "bold 28px Arial";
    ctx.fillText("VOLVER", ANCHO / 2, 655);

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
    if (pantallaActual === "inicio") { dibujarPantallaInicio(); return; }
    if (pantallaActual === "instrucciones") { dibujarPantallaInstrucciones(); return; }
    dibujarFondo();
    dibujarEnemigos();
    dibujarProyectiles();
    dibujarJugador();
    dibujarPuntuacion();
    dibujarBarraResistencia();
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
        if (posicion.x >= 450 && posicion.x <= 830 && posicion.y >= 510 && posicion.y <= 625) {
            comenzarPartida();
        } else if (posicion.x >= 1010 && posicion.x <= 1260 && posicion.y >= 10 && posicion.y <= 100) {
            pantallaActual = "instrucciones";
        }
        return;
    }

    if (pantallaActual === "instrucciones") {

    // VOLVER
    if (
        posicion.x >= 470 &&
        posicion.x <= 810 &&
        posicion.y >= 595 &&
        posicion.y <= 695
    ) {
        pantallaActual = "inicio";
        desplazamientoInstrucciones = 0;
        punteroInstrucciones = null;
        return;
    }

    // COMENZAR DESLIZAMIENTO
    punteroInstrucciones = {
        id: evento.pointerId,
        y: posicion.y
    };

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

canvas.addEventListener("pointermove", (evento) => {

    if (
        pantallaActual !== "instrucciones" ||
        !punteroInstrucciones ||
        punteroInstrucciones.id !== evento.pointerId
    ) {
        return;
    }

    evento.preventDefault();

    const posicion = obtenerPosicionToque(evento);

    const diferencia = posicion.y - punteroInstrucciones.y;

    desplazamientoInstrucciones -= diferencia;

    desplazamientoInstrucciones = Math.max(
        0,
        Math.min(
            MAX_SCROLL_INSTRUCCIONES,
            desplazamientoInstrucciones
        )
    );

    punteroInstrucciones.y = posicion.y;
});

function liberarPuntero(evento) {
    punterosActivos.delete(evento.pointerId);

    if (
        punteroInstrucciones &&
        punteroInstrucciones.id === evento.pointerId
    ) {
        punteroInstrucciones = null;
    }
}

canvas.addEventListener("pointerup", liberarPuntero);
canvas.addEventListener("pointercancel", liberarPuntero);
canvas.addEventListener("lostpointercapture", liberarPuntero);

canvas.addEventListener("contextmenu", (evento) => {
    evento.preventDefault();
});

//DESPLAZAMIENTO CON RUEDA DEL MOUSE EN INSTRUCCIONES
canvas.addEventListener("wheel", (evento) => {

    if (pantallaActual !== "instrucciones") return;

    evento.preventDefault();

    desplazamientoInstrucciones += evento.deltaY;

    desplazamientoInstrucciones = Math.max(
        0,
        Math.min(
            MAX_SCROLL_INSTRUCCIONES,
            desplazamientoInstrucciones
        )
    );

}, { passive: false });
// ==========================================
// ACTUALIZAR TODO
// ==========================================

function actualizar(factorTiempo) {

    if (!juegoActivo || juegoPausado) return;

    actualizarJugador(factorTiempo);
    actualizarResistencia();
    if (!juegoActivo) return;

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