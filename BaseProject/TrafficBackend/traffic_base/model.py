import random

from mesa import Model
from mesa.discrete_space import OrthogonalMooreGrid
from .agent import *
import json
import requests

# Función que define la dirección de la calle en la que se encuentra un semáforo
# Usada para que los agentes sepan hacia dónde moverse después de toparse con un semáforo
def direccion_semaforo(lines, r, c):
    """
    Regresa la dirección ('>', '<', '^', 'v') de la calle sobre la que
    está el semáforo en lines[r][c]. Regresa None si no la encuentra.
    """
    def char_en(fila, col):
        # Carácter en (fila, col), o None si está fuera del mapa
        if 0 <= fila < len(lines):
            linea = lines[fila].rstrip()
            if 0 <= col < len(linea):
                return linea[col]
        return None

    # 1) Vecinos horizontales: solo cuentan flechas horizontales
    for col in (c - 1, c + 1):
        ch = char_en(r, col)
        if ch in ("<", ">"):
            return ch

    # 2) Vecinos verticales: solo cuentan flechas verticales
    for fila in (r - 1, r + 1):
        ch = char_en(fila, c)
        if ch in ("^", "v"):
            return ch

    return None

# Clase que construye la ciudad y la simulación
class CityModel(Model):
    """
    Creates a model based on a city map.

    Args:
        N: Number of agents in the simulation
        seed: Random seed for the model
    """

    def __init__(self, N, seed=None):

        super().__init__(seed=seed)
        


        # Load the map dictionary. The dictionary maps the characters in the map file to the corresponding agent.
        dataDictionary = json.load(open("city_files/mapDictionary.json"))

        self.num_agents = N
        self.traffic_lights = []
        self.destinations_coords = []

        # Load the map file. The map file is a text file where each character represents an agent.
        with open("city_files/2026_base.txt") as baseFile:
            lines = baseFile.readlines()
            self.width = len(lines[0].strip())
            self.height = len(lines)
            
        matrix_dest = []
        for r, row in enumerate(lines):
                matrix_row = []
                flecha_a_num = {"v": 1, "^": 2, ">": 3, "<": 4}
                for c, col in enumerate(row.strip()):
                                
                    if col in ["v"]:
                        matrix_row.append(1)
                    elif col in ["^"]:
                        matrix_row.append(2)
                    elif col in [">"]:
                        matrix_row.append(3)
                    elif col in ["<"]:
                        matrix_row.append(4)
                    elif col in ["D"]:
                        matrix_row.append(5)
                    elif col in ["s"] or col in ["S"]:
                        flecha = direccion_semaforo(lines, r, c)
                        matrix_row.append(flecha_a_num[flecha])
                    elif col in ["#"]:
                        matrix_row.append('#')
                                
                matrix_dest.append(matrix_row)
        self.matrix_dest = matrix_dest[::-1]
        # print(matrix_dest) 

        self.grid = OrthogonalMooreGrid(
                [self.width, self.height], capacity=100, torus=False
            )

        # Goes through each character in the map file and creates the corresponding agent.
        for r, row in enumerate(lines):
                for c, col in enumerate(row.strip()):

                    cell = self.grid[(c, self.height - r - 1)]

                    if col in ["v", "^", ">", "<"]:
                        agent = Road(self, cell, dataDictionary[col])

                    elif col in ["S", "s"]:
                        direccion_calle = direccion_semaforo(lines, r, c)
                        calle = Road(self, cell, dataDictionary[direccion_calle])
                        agent = Traffic_Light(
                            self,
                            cell,
                            False if col == "S" else True,
                            int(dataDictionary[col]),
                        )
                        self.traffic_lights.append(agent)

                    elif col == "#":
                        agent = Obstacle(self, cell)

                    elif col == "D":
                        agent = Destination(self, cell)
                        self.destinations_coords.append(cell.coordinate)

        # destino = self.random.choice(self.destinations_coords)
        # Car(self, self.grid[(0, 0)], destino)
        # print(destino)
        
        self.spawn_positions = [
            [0, 0],
            [0, self.height - 1],
            [self.width - 1, 0],
            [self.width - 1, self.height - 1],
        ]
        
        self.running = True
        self.cars_spawned = 0
        self.cars_arrived = 0
        
    def spawn_cars(self):
        for x, y in self.spawn_positions:
            cell = self.grid[(x, y)]
            if any(isinstance(agent, Car) for agent in cell.agents):
                continue
            if not any(isinstance(agent, Road) for agent in cell.agents):
                continue

            destino = self.random.choice(self.destinations_coords)
            Car(self, cell, destino)
            self.cars_spawned += 1
        
      
        
    def step(self):
        self.agents.shuffle_do("step") 
        
        if self.steps > 0 and self.steps % 10 == 0:
            self.spawn_cars()
        print(self.steps)

        #Bloque usado para la simulación del concurso
"""         if self.steps > 0 and self.steps % 10 == 0:
            url = "http://10.49.12.56:5000/api/"
            endpoint = "attempt"

            data = {
                "year" : 2026,
                "classroom" : 321,
                "name" : "Equipo Goated",
                "current_cars": len(self.agents_by_type.get(Car, [])),
                "total_arrived": self.cars_arrived,
                "total_spawned": self.cars_spawned 
            }

            headers = {
                "Content-Type": "application/json"
            }

            response = requests.post(url+endpoint, data=json.dumps(data), headers=headers)

            print("Request " + "successful" if response.status_code == 200 else "failed", "Status code:", response.status_code)
            print("Response:", response.json())        
             """
            
