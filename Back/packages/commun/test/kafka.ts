import { once } from "node:events";
import { createServer, type AddressInfo } from "node:net";
import { GenericContainer, Wait } from "testcontainers";

async function trouverPortLibre(): Promise<number> {
  const serveur = createServer().listen(0);
  await once(serveur, "listening");
  const { port } = serveur.address() as AddressInfo;
  serveur.close();
  await once(serveur, "close");
  return port;
}

/** Démarre un Kafka jetable. Son port est choisi d'avance, car Kafka doit annoncer sa propre adresse. */
export async function demarrerKafka() {
  const port = await trouverPortLibre();
  const conteneur = await new GenericContainer("apache/kafka:4.3.2")
    .withEnvironment({
      KAFKA_NODE_ID: "1",
      KAFKA_PROCESS_ROLES: "broker,controller",
      KAFKA_CONTROLLER_QUORUM_VOTERS: "1@localhost:9093",
      KAFKA_CONTROLLER_LISTENER_NAMES: "CONTROLLER",
      KAFKA_LISTENERS: "LOCAL://:9094,CONTROLLER://:9093",
      KAFKA_ADVERTISED_LISTENERS: `LOCAL://localhost:${port}`,
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: "LOCAL:PLAINTEXT,CONTROLLER:PLAINTEXT",
      KAFKA_INTER_BROKER_LISTENER_NAME: "LOCAL",
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: "1",
      KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: "0",
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: "false",
    })
    .withExposedPorts({ container: 9094, host: port })
    .withWaitStrategy(Wait.forLogMessage(/Kafka Server started/))
    .start();
  return { adresse: `localhost:${port}`, arreter: () => conteneur.stop() };
}
