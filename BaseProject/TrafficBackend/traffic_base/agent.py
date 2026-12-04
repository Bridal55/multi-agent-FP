# Archivo de la definición de los agentes que participan en nuestra simulación

from mesa.discrete_space import CellAgent, FixedAgent
from .a_star import a_star

# Clase que define al agente de coche - usa A* para su movimiento
class Car(CellAgent):

    # Inicializa al agente con su ubicación de inicio, su destino y variables importantes
    def __init__(self, model, cell, destination):
        """
        Creates a new random agent.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        self.steps_taken = 0
        
        self.destination = destination
        self.path = None
        self.path_index = 0
    
    
    def step(self):
        """
        Determines the new direction it will take, and then moves.
        """
        x, y = self.cell.coordinate
        inicio = (y, x) 
        if self.path is None:
            
            caminos = a_star(
                self.model.matrix_dest,
                inicio,
                (self.destination[1], self.destination[0]),
                rng=self.random
            )
            if caminos:
                self.path = caminos[0]
            else:
                self.path = []
                print("No existe camino")

        if not self.path:
            return
            
        x, y = self.cell.coordinate 
        current_road = None
        valid_moves = [] 
        
        for agent in self.cell.agents:
                if isinstance(agent, Road):
                    current_road = agent
                    break

        if current_road is None: 
                return

        for next_cell in self.cell.neighborhood:
            if any(isinstance(agent, Destination)
                for agent in next_cell.agents) and next_cell.coordinate == self.destination and self.path_index == len(self.path) - 1:
                self.cell = next_cell
                self.steps_taken += 1
                self.model.cars_arrived += 1
                self.remove()
                return 
            
        # Error de deadlock encontrado porque dos coches querían avanzar a la misma cell y se quedaban estancados
        offsets = {"U": (0, 1), "D": (0, -1), "L": (-1, 0), "R": (1, 0)}
        dx, dy = offsets[self.path[self.path_index]]
        target = self.model.grid[(x + dx, y + dy)]
        blocker = next((a for a in target.agents if isinstance(a, Car)), None)
        if blocker and blocker.path:
            other_move = blocker.path[blocker.path_index]
            if offsets[other_move] == (-dx, -dy):
                detour_map = self.model.matrix_dest.copy()
                for nx, ny in offsets.values():
                    col, row = x + nx, y + ny
                    if 0 <= row < len(detour_map) and 0 <= col < len(detour_map[row]):
                        neighbor = self.model.grid[(col, row)]
                        if any(isinstance(a, Car) for a in neighbor.agents):
                            detour_map[row] = detour_map[row].copy()
                            detour_map[row][col] = "#"
                routes = a_star(detour_map, inicio,
                                (self.destination[1], self.destination[0]), rng=self.random)
                if routes:
                    self.path = routes[0]
                    self.path_index = 0
                    return        
            
            
        for next_cell in self.cell.neighborhood:
            if any(isinstance(agent, Car) 
                for agent in next_cell.agents):
                continue

            next_trafficlight = None
            for agent in next_cell.agents:
                 if isinstance(agent, Traffic_Light):
                    next_trafficlight = agent
                    break

            if next_trafficlight is not None and not next_trafficlight.state:
                continue
                
            next_x, next_y = next_cell.coordinate

            dx = next_x - x
            dy = next_y - y

                
            next_road = None

            for agent in next_cell.agents:
                    if isinstance(agent, Road):
                        next_road = agent
                        break
                    
            if next_road is None:
                    continue

                
            if dx == -1 and dy == 0:
                    movement_direction = "Left"

            elif dx == 1 and dy == 0:
                    movement_direction = "Right"

            elif dx == 0 and dy == 1:
                    movement_direction = "Up"

            elif dx == 0 and dy == -1:
                    movement_direction = "Down"

            else:
                continue

                
            if current_road.valid(movement_direction) and next_road.valid(movement_direction) and movement_direction[0] == self.path[self.path_index]:
                valid_moves.append([next_cell, movement_direction])
                    
        if valid_moves:
            next_cell, movement_direction = self.random.choice(valid_moves) 
            self.cell = next_cell
            self.steps_taken += 1
            self.path_index += 1
     
# Clase de agente de semáforo, FixedAgent porque se queda en su mismo lugar
class Traffic_Light(FixedAgent):
    """
    Traffic light. Where the traffic lights are in the grid.
    """
    def __init__(self, model, cell, state = False, timeToChange = 10):
        """
        Creates a new Traffic light.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
            state: Whether the traffic light is green or red
            timeToChange: After how many step should the traffic light change color 
        """
        super().__init__(model)
        self.cell = cell
        self.state = state
        self.timeToChange = timeToChange

    def step(self):
        """ 
        To change the state (green or red) of the traffic light in case you consider the time to change of each traffic light.
        """
        if self.model.steps % self.timeToChange == 0:
            self.state = not self.state

# Clase de FixedAgent del destino al que quieren llegar los agentes
class Destination(FixedAgent):
    """
    Destination agent. Where each car should go.
    """
    def __init__(self, model, cell):
        """
        Creates a new destination agent
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        
        
        
        
# Clase de FixedAgent de los obstaculos (los edificios)
class Obstacle(FixedAgent):
    """
    Obstacle agent. Just to add obstacles to the grid.
    """
    def __init__(self, model, cell):
        """
        Creates a new obstacle.
        
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell

# Clase de FixedAgent de las calles
class Road(FixedAgent):
    """
    Road agent. Determines where the cars can move, and in which direction.
    """
    def __init__(self, model, cell, direction= "Left"):
        """
        Creates a new road.
        Args:
            model: Model reference for the agent
            cell: The initial position of the agent
        """
        super().__init__(model)
        self.cell = cell
        self.direction = direction
        
    def valid(self, movement_direction):
        
        if self.direction == "Left" and movement_direction == "Right":
            return False

        elif self.direction == "Right" and movement_direction == "Left":
            return False

        elif self.direction == "Up" and movement_direction == "Down":
            return False

        elif self.direction == "Down" and movement_direction == "Up":
            return False
        else:
            return True

                          

