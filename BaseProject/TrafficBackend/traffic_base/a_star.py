# Algoritmo de A* usado para encontrar y definir la trayectoria de los agentes

import numpy as np   
from functools import lru_cache
import heapq
import math

class Paso:
    def __init__(self, fila, columna, direccion):
        self.fila = fila
        self.columna = columna
        self.direccion = direccion



df = [1, -1, 0, 0]
dc = [0, 0, -1, 1]
direccion = ["U", "D", "L", "R"]
direccion_nums = [2, 1, 4, 3]


def h(fila, columna, dest_fila, dest_columna):
    return abs(dest_fila - fila) + abs(dest_columna - columna)

def valido(matrix_dest, fila, columna, nueva_fila, nueva_columna, movement_direction_nums, destination):

    if nueva_fila < 0 or nueva_fila >= len(matrix_dest):
        return False

    if nueva_columna < 0 or nueva_columna >= len(matrix_dest[0]):
        return False


    current_road = matrix_dest[fila][columna]
    next_road = matrix_dest[nueva_fila][nueva_columna]

    if current_road not in [1, 2, 3, 4]:
        return False

    if next_road not in [1, 2, 3, 4, 5]:
        return False

    if next_road == 5:
        if (nueva_fila, nueva_columna) != destination:
            return False

    for road_direction in [current_road, next_road]:

        if road_direction == 4 and movement_direction_nums == 3:
            return False

        elif road_direction == 3 and movement_direction_nums == 4:
            return False

        elif road_direction == 2 and movement_direction_nums == 1:
            return False

        elif road_direction == 1 and movement_direction_nums == 2:
            return False

    return True




def reconstruct_path(fila, columna, camino, caminos, inicio_fila, inicio_col, came_from): 
    if fila == inicio_fila and columna == inicio_col:
        resultado = camino.copy()
        resultado.reverse()
        caminos.append(resultado)
        return


    for paso in came_from[fila][columna]:

        camino.append(paso.direccion)

        reconstruct_path(
            paso.fila, paso.columna, camino, caminos,
            inicio_fila, inicio_col , came_from
        )

        camino.pop()
    

def a_star(matrix_dest, inicio, destination, *, rng=None):

    caminos = []

    
    if not matrix_dest or not matrix_dest[0]:
        return caminos

    height = len(matrix_dest)
    width = len(matrix_dest[0])

    
    inicio_fila, inicio_col = inicio
    dest_fila, dest_col = destination

    
    if not (0 <= inicio_fila < height and
            0 <= inicio_col < width):
        return caminos

    
    if not (0 <= dest_fila < height and
            0 <= dest_col < width):
        return caminos

    
    if matrix_dest[inicio_fila][inicio_col] not in [1, 2, 3, 4]:
        return caminos

    
    if matrix_dest[dest_fila][dest_col] != 5:
        return caminos

    
    g_score = [
        [float("inf") for _ in range(width)]
        for _ in range(height)
    ]

   
    came_from = [
        [[] for _ in range(width)]
        for _ in range(height)
    ]

    # Priority queue py 
    open_set = []

    g_score[inicio_fila][inicio_col] = 0

    heapq.heappush(open_set, (
        h(inicio_fila, inicio_col, dest_fila, dest_col),
        inicio_fila,
        inicio_col
    ))

    while open_set:

        f, fila, columna = heapq.heappop(open_set)

        
        if f != g_score[fila][columna] + h(
            fila, columna, dest_fila, dest_col
        ):
            continue

        
        if f > g_score[dest_fila][dest_col]:
            break

        
        if fila == dest_fila and columna == dest_col:
            continue

        
        for i in range(4):

            nueva_fila = fila + df[i]
            nueva_columna = columna + dc[i]

            if not valido(
                matrix_dest,
                fila, columna,
                nueva_fila, nueva_columna,
                direccion_nums[i],
                destination
            ):
                continue

            tentative_g_score = g_score[fila][columna] + 1

            
            if tentative_g_score < g_score[nueva_fila][nueva_columna]:

                g_score[nueva_fila][nueva_columna] = tentative_g_score

                came_from[nueva_fila][nueva_columna].clear()

                came_from[nueva_fila][nueva_columna].append(
                    Paso(fila, columna, direccion[i])
                )

                f_score = tentative_g_score + h(
                    nueva_fila, nueva_columna,
                    dest_fila, dest_col
                )

                heapq.heappush(open_set, (
                    f_score,
                    nueva_fila,
                    nueva_columna
                ))

            
            elif tentative_g_score == g_score[nueva_fila][nueva_columna]:

                came_from[nueva_fila][nueva_columna].append(
                    Paso(fila, columna, direccion[i])
                )

    
    if g_score[dest_fila][dest_col] != float("inf"):

        camino = []

        if rng is not None:
            # Weight each predecessor by its number of shortest prefixes.
            @lru_cache(maxsize=None)
            def count_paths(row, col):
                if (row, col) == inicio:
                    return 1
                return sum(count_paths(p.fila, p.columna) for p in came_from[row][col])

            row, col = destination
            while (row, col) != inicio:
                parents = came_from[row][col]
                ticket = rng.randrange(count_paths(row, col))
                for parent in parents:
                    weight = count_paths(parent.fila, parent.columna)
                    if ticket < weight:
                        camino.append(parent.direccion)
                        row, col = parent.fila, parent.columna
                        break
                    ticket -= weight
            camino.reverse()
            return [camino]

        reconstruct_path(
            dest_fila, dest_col,
            camino, caminos,
            inicio_fila, inicio_col,
            came_from
        )

    caminos.sort()

    return caminos
