require('ts-node/register');
import express from 'express';
const app = express();
app.use(express.static('.'));
app.listen(8081,()=>console.log('Kanban server running at http://localhost:8081'));