# Archivo que genera el heatmap y las matrices de Transition y States
# Algunas partes fueron hechas con ayuda de IA
# Uso (desde BaseProject/TrafficBackend):
# python heatmap.py Sim  --Steps 300
# python heatmap.py Plot --Every 5 --FPS 10
# python heatmap.py All  --Steps 300

import argparse
import datetime
import os

import imageio.v2 as imageio
import matplotlib

matplotlib.use("Agg")  # sin ventana, solo genera archivos
import numpy
import pandas
from matplotlib import pyplot
from matplotlib.colors import ListedColormap, LogNorm

# CityModel abre "city_files/..." con ruta relativa, así que trabajamos
# siempre desde la carpeta de este archivo. (Idea desarrollada con ayuda de IA)
BASE = os.path.dirname(os.path.abspath(__file__))

from traffic_base.agent import Car, Destination, Obstacle, Traffic_Light
from traffic_base.model import CityModel


def in_base(path):
    """Convierte una ruta relativa en ruta dentro de TrafficBackend."""
    return path if os.path.isabs(path) else os.path.join(BASE, path)


def new_model(seed):
    cwd = os.getcwd()
    os.chdir(BASE)
    try:
        return CityModel(0, seed=seed)
    finally:
        os.chdir(cwd)


# simulación - se corre para guardar los resultados en el csv con el que se graficarán los datos
# basado en los trabajos de clase del módulo de Agents

def Sim(Options):
    model = new_model(Options.Seed)
    shape = (model.height, model.width)

    rows = []
    for step in range(1, Options.Steps + 1):
        model.step()

        for car in model.agents_by_type.get(Car, []):
            x, y = car.cell.coordinate
            node = numpy.ravel_multi_index((y, x), shape)
            rows.append({"Step": step, "Car": car.unique_id, "Node": int(node)})

        if step % 50 == 0:
            n_cars = len(model.agents_by_type.get(Car, []))
            print(f"  step {step}/{Options.Steps}  coches activos: {n_cars}")

    DF = pandas.DataFrame(rows, columns=["Step", "Car", "Node"])
    DF.to_csv(in_base(Options.CSV), index=False)
    print(f"CSV guardado en: {in_base(Options.CSV)}  ({len(DF)} registros)")


# gráficas

def city_layout(model):
    """
    Matriz (height, width) con el tipo de cada celda para el fondo:
    0 = calle, 1 = obstáculo, 2 = destino, 3 = semáforo.
    """
    layout = numpy.zeros((model.height, model.width), dtype=numpy.uint8)
    for cell in model.grid.all_cells:
        x, y = cell.coordinate
        kinds = {type(a) for a in cell.agents}
        if Obstacle in kinds:
            layout[y, x] = 1
        elif Destination in kinds:
            layout[y, x] = 2
        elif Traffic_Light in kinds:
            layout[y, x] = 3
    return layout


def heat_until(DF, step, shape):
    """Conteo acumulado de ocupación por celda hasta `step` (incluido)."""
    nodes = DF.loc[DF["Step"] <= step, "Node"].to_numpy()
    counts = numpy.bincount(nodes, minlength=shape[0] * shape[1])
    return counts.reshape(shape)

# función draw hecha con ayuda de IA
def draw(heat, layout, vmax, title):
    """Dibuja un frame: ciudad de fondo + heatmap encima. Regresa la figura."""
    fig, ax = pyplot.subplots(figsize=(7, 7))

    # Fondo: calles blanco, edificios gris, destinos azul, semáforos verde.
    background = ListedColormap(["#ffffff", "#8c8c8c", "#4a78c2", "#3c9a5f"])
    ax.imshow(layout, cmap=background, vmin=0, vmax=3,
              origin="lower", interpolation="nearest")

    # Heatmap: solo celdas con al menos un coche. Escala logarítmica porque
    # unas pocas celdas (colas en los puntos de spawn) tienen muchísimo más
    # tráfico que el resto y en escala lineal aplastarían todo lo demás.
    masked = numpy.ma.masked_where(heat == 0, heat)
    im = ax.imshow(masked, cmap="YlOrRd",
                   norm=LogNorm(vmin=1, vmax=max(vmax, 2)),
                   origin="lower", interpolation="nearest")

    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04,
                 label="Ocupación (coche·step, escala log)")
    ax.set_title(title)
    ax.set_xlabel("x (columna)")
    ax.set_ylabel("y (fila)")
    fig.tight_layout()
    return fig


def figure_to_frame(fig):
    fig.canvas.draw()
    frame = numpy.asarray(fig.canvas.buffer_rgba())[:, :, :3].copy()
    pyplot.close(fig)
    return frame


def Plot(Options):
    DF = pandas.read_csv(in_base(Options.CSV))
    if DF.empty:
        print("El CSV no tiene registros; corre primero el comando Sim.")
        return

    model = new_model(None)  # solo para leer el mapa, no se simula
    shape = (model.height, model.width)
    layout = city_layout(model)
    last_step = int(DF["Step"].max())

    # PNG final con todo el recorrido.
    final = heat_until(DF, last_step, shape)
    fig = draw(final, layout, final.max(),
               f"Heatmap de tráfico — {last_step} steps")
    fig.savefig(in_base(Options.PNG), dpi=120)
    pyplot.close(fig)
    print(f"PNG guardado en: {in_base(Options.PNG)}")

    # GIF: acumulado cada `Every` steps. vmax fijo para que los colores
    # sean comparables entre frames y se vea cómo se "calienta" la ciudad.
    if Options.GIF:
        frames = []
        steps = list(range(Options.Every, last_step + 1, Options.Every))
        if not steps or steps[-1] != last_step:
            steps.append(last_step)
        for step in steps:
            heat = heat_until(DF, step, shape)
            fig = draw(heat, layout, final.max(),
                       f"Heatmap de tráfico — Step {step}")
            frames.append(figure_to_frame(fig))
        imageio.mimsave(in_base(Options.GIF), frames,
                        duration=1 / Options.FPS, loop=0)
        print(f"GIF guardado en: {in_base(Options.GIF)}  ({len(frames)} frames)")


def All(Options):
    Sim(Options)
    Plot(Options)

def Matrices(Options):
    DF = pandas.read_csv(in_base(Options.CSV)).sort_values(["Car", "Step"])
    if DF.empty:
        print("El CSV no tiene registros; corre primero el comando Sim.")
        return

    model = new_model(None)  # solo para leer el mapa, no se simula
    shape = (model.height, model.width)
    n = shape[0]*shape[1]
    print(shape)
    print(n)

    nodo = DF["Node"].to_numpy()
    coche = DF["Car"].to_numpy()

    # Con esto encontramos las transiciones comparando el arreglo desde y el arreglo hasta
    same = coche[1:] == coche[:-1] #arreglo desde el segundo al penultimo comparar coche de renglon con coche de renglon siguiente. sirve para asegurar que los dos renglones sean del mismo coche
    desde = nodo[:-1][same]
    hasta = nodo[1:][same]
    print(len(desde))
    print((desde == hasta).sum())

    T = numpy.zeros((n, n)) # matriz que cuentas las transiciones
    numpy.add.at(T, (desde, hasta), 1) # donde= donde estaba el coche, hasta= dondes está el coche un step después
    print(T.sum(), len(desde))   # deben ser iguales que desde

    S = (T>0).astype(int) #matriz de true o false pero en 1 o 0 donde true es que hubo una transicion
    rows = T.sum(axis=1, keepdims=True)
    P = numpy.divide(T, rows, out=numpy.zeros_like(T), where=rows>0)
    print(S.sum())
    print(numpy.unique(P.sum(axis=1).round(6)))

    # Esto sirve para que al hacer la matriz no se vea todo blanco
    keep = (T.sum(axis=1) > 0) | (T.sum(axis=0) > 0) # Recortar para que solo aparezcan los estados que son origen o destino
    S_small = S[keep][:, keep] # recortar S
    P_small = P[keep][:, keep] # recortar P

    #Graficar S
    fig, ax = pyplot.subplots(figsize=(7, 7))
    ax.matshow(S_small, cmap="binary", interpolation="nearest")
    ax.set_title("State matrix S")
    ax.set_xlabel("estado destino (j)")
    ax.set_ylabel("estado origen (i)")
    fig.tight_layout()
    fig.savefig(in_base(f"{Options.Prefix}_S.png"), dpi=150)
    pyplot.close(fig)

    #Graficar P
    fig, ax = pyplot.subplots(figsize=(7, 7))
    masked = numpy.ma.masked_where(P_small == 0, P_small)
    im = ax.matshow(masked, cmap="viridis", vmin=0, vmax=1, interpolation="nearest")
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04, label="P(i → j)")
    ax.set_title("Transition matrix P")
    ax.set_xlabel("estado destino (j)")
    ax.set_ylabel("estado origen (i)")
    fig.tight_layout()
    fig.savefig(in_base(f"{Options.Prefix}_P.png"), dpi=150)
    pyplot.close(fig)
    pass


# CLI - con ayuda de IA para definir algunos comandos

def main():
    parser = argparse.ArgumentParser("heatmap", description="Heatmap de tráfico")
    subparsers = parser.add_subparsers(dest="cmd", required=True)

    def common(sp):
        sp.add_argument("--CSV", default="heatmap_positions.csv", type=str, help="CSV con las posiciones (Step, Car, Node)")

    def sim_args(sp):
        sp.add_argument("--Steps", default=300, type=int, help="Steps a simular")
        sp.add_argument("--Seed", default=None, type=int, help="Semilla del modelo")

    def plot_args(sp):
        sp.add_argument("--PNG", default="heatmap.png", type=str, help="Imagen final")
        sp.add_argument("--GIF", default="heatmap.gif", type=str, help="GIF del acumulado (vacío para no generarlo)")
        sp.add_argument("--Every", default=5, type=int, help="Steps entre frames del GIF")
        sp.add_argument("--FPS", default=10, type=int, help="Frames por segundo del GIF")

    sp = subparsers.add_parser("Sim", description="Corre la simulación y guarda el CSV")
    common(sp); sim_args(sp)
    sp.set_defaults(func=Sim)

    sp = subparsers.add_parser("Plot", description="Genera PNG y GIF desde el CSV")
    common(sp); plot_args(sp)
    sp.set_defaults(func=Plot)

    sp = subparsers.add_parser("All", description="Sim + Plot")
    common(sp); sim_args(sp); plot_args(sp)
    sp.set_defaults(func=All)

    sp = subparsers.add_parser("Matrices", description="Genera State y Transition matrix")
    common(sp); 
    sp.add_argument("--Prefix", default="matrix", type=str, help="Prefijo de los archivos de salida")
    sp.set_defaults(func=Matrices)


    Options = parser.parse_args()
    print(str(Options) + "\n")
    Options.func(Options)


if __name__ == "__main__":
    print("\n" + "\033[0;32m" + "[start] " + str(datetime.datetime.now()) + "\033[0m" + "\n")
    main()
    print("\n" + "\033[0;32m" + "[end] " + str(datetime.datetime.now()) + "\033[0m" + "\n")
